"""
Page Inspector — Playwright-based DOM schema extractor.

Before the LLM generates test steps, this module:
1. Logs into the target app using environment credentials
2. Navigates to the URL(s) mentioned in the Jira ticket
3. Extracts the real DOM schema: inputs, buttons, tables, containers
4. Returns structured JSON that gets injected into the LLM prompt

This guarantees generated selectors match the real page — zero hallucinations.

Supports both LOCAL (http://localhost:3000) and STAGING (https://deb.careers360.de) apps.
"""
from __future__ import annotations

import json
import logging
import re
import subprocess
import sys
import tempfile
from pathlib import Path
from typing import Any

logger = logging.getLogger(__name__)


# ── Playwright inspection script (runs in Node subprocess) ────────────────────

_INSPECTOR_SCRIPT = """
// Use path-based require first (most reliable when cwd=project root), fallback to bare require
let playwright;
try {{ playwright = require('./node_modules/playwright'); }}
catch(e) {{ playwright = require('playwright'); }}
const {{ chromium }} = playwright;

(async () => {{
  let browser;
  const pageUrl = process.env.PI_PAGE_URL || '';
  try {{
    browser = await chromium.launch({{ headless: true }});
    const context = await browser.newContext({{
      ignoreHTTPSErrors: true,
      viewport: {{ width: 1280, height: 720 }},
    }});
    const page = await context.newPage();

    // Step 1: Login if credentials provided
    const loginUrl  = process.env.PI_LOGIN_URL  || '';
    const username  = process.env.PI_USERNAME   || '';
    const password  = process.env.PI_PASSWORD   || '';
    const emailSel  = process.env.PI_EMAIL_SEL  || "input[placeholder='Email']";
    const passSel   = process.env.PI_PASS_SEL   || "input[placeholder='Password']";
    const submitSel = process.env.PI_SUBMIT_SEL || 'button[type=submit], button.cmslogin-submit';

    if (loginUrl && username && password) {{
      await page.goto(loginUrl, {{ waitUntil: 'networkidle', timeout: 30000 }});
      await page.fill(emailSel, username);
      await page.fill(passSel, password);
      await page.click(submitSel);
      // Wait for sidebar layout to appear (successful login redirect)
      await page.waitForSelector('.cms_sidebar, .cms_layout', {{ timeout: 15000 }}).catch(() => {{}});
      // Give React time to mount components
      await page.waitForTimeout(1500);
    }}

    // Step 2: Navigate to the target page via React Router (sidebar/nav link or goto)
    if (pageUrl) {{
      const targetPath = new URL(pageUrl).pathname;
      const linkSelector = `a[href="${{targetPath}}"]`;

      // Wait for the link selector to mount/appear in the sidebar
      await page.waitForSelector(linkSelector, {{ timeout: 8000 }}).catch(() => {{}});

      // Try sidebar/nav link first (React Router client-side navigation)
      const link = await page.$(linkSelector);
      if (link) {{
        await link.click();
        // Wait for React Router to finish the client-side navigation
        await page.waitForLoadState('domcontentloaded', {{ timeout: 10000 }}).catch(() => {{}});
        await page.waitForTimeout(2000); // give React useEffect time to fire data fetches
      }} else {{
        // Fallback: direct navigation
        await page.goto(pageUrl, {{ waitUntil: 'networkidle', timeout: 30000 }});
      }}

      // Poll up to 10s for page-specific content (NOT sidebar elements which always exist)
      const pageContentSelectors = [
        'input.form-control',     // Bootstrap form inputs
        'input.input_pd',         // CMS-specific input class
        '.examfilter',            // CMS filter panel
        '.all_task',              // CMS content area
        '.rdt_TableRow',          // React data table rows
        'table tbody tr',         // Standard HTML table
        '[class*="examfilter"]',  // Any filter panel variant
        '[class*="exam_table"]',  // Any table variant
        'main input',             // Input inside main content
      ];

      const start = Date.now();
      let foundContent = false;
      while (Date.now() - start < 10000) {{
        try {{
          for (const sel of pageContentSelectors) {{
            const el = await page.$(sel);
            if (el) {{
              foundContent = true;
              await page.waitForTimeout(1500); // wait for full async render
              break;
            }}
          }}
        }} catch (navErr) {{
          // Page still navigating — wait and retry
          await page.waitForTimeout(500);
          continue;
        }}
        if (foundContent) break;
        await page.waitForTimeout(400);
      }}
      // Final grace period for API data
      await page.waitForTimeout(500);
    }}

    // Step 3: Extract DOM schema
    const schema = await page.evaluate(() => {{
      const result = {{
        url: location.href,
        title: document.title,
        inputs: [],
        buttons: [],
        selects: [],
        react_selects: [],
        data_table: null,
        containers: [],
        links: [],
      }};

      // ── Inputs ──────────────────────────────────────────────────────────────
      document.querySelectorAll('input:not([type=hidden]):not([type=submit])').forEach(el => {{
        result.inputs.push({{
          tag: 'input',
          type: el.type || 'text',
          id: el.id || null,
          name: el.name || null,
          placeholder: el.placeholder || null,
          class: el.className || null,
          selector: el.id ? `#${{el.id}}` :
                    el.name ? `input[name="${{el.name}}"]` :
                    el.placeholder ? `input[placeholder="${{el.placeholder}}"]` :
                    el.className?.split(' ').filter(Boolean).map(c => `.${{c}}`).join('') || 'input',
        }});
      }});

      // ── Textareas ────────────────────────────────────────────────────────────
      document.querySelectorAll('textarea').forEach(el => {{
        const rect = el.getBoundingClientRect();
        if (rect.width === 0) return;
        result.inputs.push({{
          tag: 'textarea',
          id: el.id || null,
          name: el.name || null,
          placeholder: el.placeholder || null,
          selector: el.id ? `#${{el.id}}` : el.name ? `textarea[name="${{el.name}}"]` : 'textarea',
        }});
      }});

      // ── Buttons (exclude nav/sidebar/header buttons, only main content area) ────────
      document.querySelectorAll('button:not([aria-hidden])').forEach(el => {{
        // Skip buttons inside global navigation headers, sidebars or brand headers
        if (el.closest('.cms_sidebar, .cms_sidebar_brand, .Dheader, nav, header, footer')) return;
        
        const text = el.textContent?.trim() || '';
        if (!text || text.length > 80) return;
        const cls = el.className || '';
        const primaryCls = cls.split(' ').filter(c => c && !c.startsWith('sc-') && !c.includes('sidebar')).join('.');
        result.buttons.push({{
          text: text.substring(0, 60),
          type: el.type || 'button',
          class: cls || null,
          id: el.id || null,
          selector: el.id ? `#${{el.id}}` :
                    primaryCls ? `button.${{primaryCls.split('.').filter(Boolean)[0]}}` :
                    `button:has-text("${{text.substring(0, 30)}}")`,
        }});
      }});

      // ── Native selects ───────────────────────────────────────────────────────
      document.querySelectorAll('select').forEach(el => {{
        const rect = el.getBoundingClientRect();
        if (rect.width === 0) return;
        const options = Array.from(el.options).map(o => o.text.trim()).filter(Boolean);
        result.selects.push({{
          id: el.id || null,
          name: el.name || null,
          options: options,
          selector: el.id ? `select#${{el.id}}` : el.name ? `select[name="${{el.name}}"]` : 'select',
        }});
      }});

      // ── React Select dropdowns ───────────────────────────────────────────────
      document.querySelectorAll('[class*="css-"][class*="container"], [class*="react-select"]').forEach(el => {{
        const rect = el.getBoundingClientRect();
        if (rect.width === 0) return;
        const input = el.querySelector('input');
        const inputId = input?.id || null;
        result.react_selects.push({{
          input_id: inputId,
          input_selector: inputId ? `input#${{inputId}}` : null,
          container_class: el.className?.split(' ').find(c => c.includes('container')) || null,
          // Options rendered when open - captured from DOM if already open
          option_prefix: inputId ? `#react-select-${{inputId?.match(/\\d+/)?.[0] || '2'}}-option-` : '#react-select-2-option-',
          note: 'Click input_selector to open, then click option_prefix + 0/1/2 etc.',
        }});
      }});

      // ── React Data Table Component ───────────────────────────────────────────
      if (document.querySelector('.rdt_Table, .rdt_TableBody')) {{
        const rows = document.querySelectorAll('.rdt_TableRow');
        const headers = Array.from(document.querySelectorAll('.rdt_TableCol')).map((c, i) => ({{
          index: i + 1,
          text: c.textContent?.trim() || '',
          cell_selector: `.rdt_TableCell:nth-child(${{i + 1}})`,
          cell_id_pattern: `[id^="cell-${{i + 1}}-"]`,
        }}));
        result.data_table = {{
          type: 'react-data-table-component',
          table_selector: 'div.rdt_Table',
          body_selector: 'div.rdt_TableBody',
          row_selector: 'div.rdt_TableRow',
          row_count: rows.length,
          headers: headers,
          note: 'Use div.rdt_TableRow (NOT table tbody tr). Navigate via sidebar link, not page.goto().',
        }};
      }}
      // Standard HTML table
      else if (document.querySelector('table tbody tr')) {{
        const headers = Array.from(document.querySelectorAll('table thead th')).map((th, i) => ({{
          index: i + 1,
          text: th.textContent?.trim() || '',
          cell_selector: `table tbody tr td:nth-child(${{i + 1}})`,
        }}));
        result.data_table = {{
          type: 'html-table',
          table_selector: 'table',
          body_selector: 'table tbody',
          row_selector: 'table tbody tr',
          row_count: document.querySelectorAll('table tbody tr').length,
          headers: headers,
          note: 'Standard HTML table — table tbody tr works.',
        }};
      }}

      // ── Key containers ───────────────────────────────────────────────────────
      ['form', '[class*="filter"]', '[class*="examfilter"]', '[class*="card"]',
       '[class*="modal"]', '[class*="dialog"]', 'main', '[role="main"]'].forEach(sel => {{
        const el = document.querySelector(sel);
        if (!el) return;
        const rect = el.getBoundingClientRect();
        if (rect.width === 0) return;
        result.containers.push({{
          selector: sel,
          class: el.className?.split(' ').filter(Boolean).slice(0, 3).join(' ') || null,
        }});
      }});

      // ── Navigation links (for React Router navigation) ───────────────────────
      document.querySelectorAll('nav a, [class*="sidebar"] a, [class*="navbar"] a').forEach(el => {{
        const rect = el.getBoundingClientRect();
        if (rect.width === 0) return;
        const href = el.getAttribute('href') || '';
        const text = el.textContent?.trim() || '';
        if (href && text) {{
          result.links.push({{ href, text: text.substring(0, 40), selector: `a[href="${{href}}"]` }});
        }}
      }});

      return result;
    }});

    console.log(JSON.stringify(schema, null, 2));
  }} catch (err) {{
    console.log(JSON.stringify({{ error: err.message || String(err), url: pageUrl }}, null, 2));
  }} finally {{
    if (browser) {{
      await browser.close().catch(() => {{}});
    }}
  }}
}})();
"""



class PageInspector:
    """
    Inspects a live web page and returns a structured DOM schema.

    Usage:
        inspector = PageInspector(
            base_url='https://deb.careers360.de',
            login_path='/cms/login',
            username='user@example.com',
            password='secret',
        )
        schema = inspector.inspect('/cms/author')
    """

    def __init__(
        self,
        base_url: str,
        login_path: str = '/cms/login',
        username: str = '',
        password: str = '',
        email_selector: str = "input[placeholder='Email']",
        password_selector: str = "input[placeholder='Password']",
        submit_selector: str = 'button.cmslogin-submit',
        timeout: int = 60,
    ):
        self.base_url = base_url.rstrip('/')
        self.login_url = f'{self.base_url}{login_path}' if login_path else ''
        self.username = username
        self.password = password
        self.email_selector = email_selector
        self.password_selector = password_selector
        self.submit_selector = submit_selector
        self.timeout = timeout

    def inspect(self, page_path: str) -> dict[str, Any]:
        """
        Navigate to base_url + page_path and extract the DOM schema.
        Returns a dict with inputs, buttons, selects, data_table, etc.
        """
        page_url = f'{self.base_url}{page_path}' if page_path.startswith('/') else page_path

        # Find the qaforge_api project root (where node_modules lives)
        from django.conf import settings as dj_settings
        project_root = str(dj_settings.BASE_DIR)

        # Write the inspector script INSIDE project root so ./node_modules/playwright resolves
        import uuid
        script_path = f'{project_root}/.pi_inspector_{uuid.uuid4().hex[:8]}.cjs'
        with open(script_path, 'w') as f:
            f.write(_INSPECTOR_SCRIPT.format())  # no format args — braces are escaped

        env = {
            'PATH': '/usr/local/bin:/usr/bin:/bin:/opt/homebrew/bin',
            'PI_LOGIN_URL': self.login_url,
            'PI_PAGE_URL': page_url,
            'PI_USERNAME': self.username,
            'PI_PASSWORD': self.password,
            'PI_EMAIL_SEL': self.email_selector,
            'PI_PASS_SEL': self.password_selector,
            'PI_SUBMIT_SEL': self.submit_selector,
        }

        env['NODE_PATH'] = f'{project_root}/node_modules'

        try:
            result = subprocess.run(
                ['node', script_path],
                capture_output=True,
                text=True,
                timeout=self.timeout,
                env=env,
                cwd=project_root,  # run from project root so require() finds node_modules
            )
            if result.returncode != 0:
                logger.warning(
                    f'[PageInspector] Node script exited {result.returncode}: {result.stderr[:500]}'
                )
                return {'error': result.stderr[:500], 'url': page_url}

            schema = json.loads(result.stdout)
            logger.info(
                f'[PageInspector] Extracted schema from {page_url}: '
                f'{len(schema.get("inputs", []))} inputs, '
                f'{len(schema.get("buttons", []))} buttons, '
                f'table={schema.get("data_table", {}).get("type") if schema.get("data_table") else None}'
            )
            return schema

        except subprocess.TimeoutExpired:
            logger.warning(f'[PageInspector] Timeout inspecting {page_url}')
            return {'error': 'timeout', 'url': page_url}
        except json.JSONDecodeError as e:
            logger.warning(f'[PageInspector] Could not parse schema JSON: {e}')
            return {'error': str(e), 'url': page_url}
        finally:
            Path(script_path).unlink(missing_ok=True)

    def inspect_multiple(self, paths: list[str]) -> dict[str, dict]:
        """Inspect multiple pages and return a dict of path → schema."""
        results = {}
        for path in paths:
            try:
                results[path] = self.inspect(path)
            except Exception as e:
                logger.warning(f'[PageInspector] Failed to inspect {path}: {e}')
                results[path] = {'error': str(e)}
        return results


def extract_urls_from_jira(issue_data: dict) -> list[str]:
    """
    Extract app URL paths from Jira issue data (description, ACs, etc.).
    Returns a deduplicated list of paths like ['/cms/author', '/cms/dashboard'].
    """
    text = ' '.join([
        issue_data.get('description', ''),
        issue_data.get('acceptance_criteria', ''),
        issue_data.get('summary', ''),
    ])

    # Match paths like /cms/author, /admin/users, /app/dashboard
    path_pattern = re.compile(r'(?:^|[\s"\'])(/(?:cms|admin|app|dashboard|api)[/\w-]+)', re.MULTILINE)
    paths = list(dict.fromkeys(path_pattern.findall(text)))  # deduplicate preserving order

    # Filter out API paths (those go to api_call steps, not UI navigation)
    ui_paths = [p for p in paths if not p.startswith('/api/')]
    return ui_paths[:3]  # cap at 3 pages to avoid long inspection times


def format_schema_for_prompt(schemas: dict[str, dict]) -> str:
    """
    Format page schemas into a concise, LLM-friendly string to inject into the prompt.
    """
    if not schemas:
        return ''

    lines = [
        '## REAL PAGE DOM SCHEMA (use ONLY these selectors — do not invent selectors)',
        '',
        '> These selectors were extracted from the live app. If a selector is not listed here, it does not exist.',
        '',
    ]

    for path, schema in schemas.items():
        if schema.get('error'):
            lines.append(f'### Page: {path}  ⚠️ Could not inspect ({schema["error"]})')
            continue

        lines.append(f'### Page: {path}')
        lines.append(f'URL: {schema.get("url", path)}')

        # Important navigation note
        if schema.get('data_table', {}) and schema['data_table'].get('type') == 'react-data-table-component':
            lines.append('')
            lines.append('⚠️ NAVIGATION NOTE: This is a React SPA. Navigate to this page by clicking')
            lines.append('   `a[href="<path>"]` (sidebar link) AFTER login — NOT via page.goto().')
            lines.append('   Direct goto() will not trigger the data API call.')

        # Inputs
        if schema.get('inputs'):
            lines.append('')
            lines.append('**Form Inputs:**')
            for inp in schema['inputs']:
                desc = inp.get('placeholder') or inp.get('name') or inp.get('id') or inp['tag']
                lines.append(f'  - `{inp["selector"]}` — {desc} (type={inp.get("type","text")})')

        # Buttons
        if schema.get('buttons'):
            lines.append('')
            lines.append('**Buttons:**')
            seen = set()
            for btn in schema['buttons']:
                key = btn['selector']
                if key in seen:
                    continue
                seen.add(key)
                lines.append(f'  - `{btn["selector"]}` — "{btn["text"]}"')

        # React Selects
        if schema.get('react_selects'):
            lines.append('')
            lines.append('**Dropdown (React Select):**')
            for rs in schema['react_selects']:
                if rs.get('input_selector'):
                    lines.append(f'  - Click `{rs["input_selector"]}` to open dropdown')
                    lines.append(f'  - Options: `{rs["option_prefix"]}0`, `{rs["option_prefix"]}1`, ...')
                    lines.append(f'  - NOTE: {rs["note"]}')

        # Native selects
        if schema.get('selects'):
            lines.append('')
            lines.append('**Native Select elements:**')
            for sel in schema['selects']:
                lines.append(f'  - `{sel["selector"]}` options: {sel["options"][:5]}')

        # Data table
        if schema.get('data_table'):
            dt = schema['data_table']
            lines.append('')
            lines.append(f'**Data Table ({dt["type"]}):**')
            lines.append(f'  - Row selector: `{dt["row_selector"]}` ({dt["row_count"]} rows visible)')
            lines.append(f'  - Body selector: `{dt["body_selector"]}`')
            if dt.get('headers'):
                lines.append('  - Columns:')
                for h in dt['headers']:
                    lines.append(f'    - Col {h["index"]} "{h["text"]}": `{h["cell_id_pattern"]}`')
            lines.append(f'  - ⚠️ {dt.get("note", "")}')

        lines.append('')

    return '\n'.join(lines)
