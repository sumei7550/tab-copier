# Chrome Web Store listing kit — Tab Copier 1.3

## Product positioning

**For researchers, writers, and knowledge workers who need to move a set of browser tabs into notes.** Tab Copier copies selected tabs as Markdown, plain URLs, title + URL, or HTML links. The free version allows 3 copies per day, up to 20 tabs per copy. Paid Pro passes unlock unlimited copying, tab groups, duplicate URL removal, and advanced Markdown styles. Tab titles, URLs, and copied text stay on the device.

Use the **Workflow & planning** category. Do not use competitor names or claims such as “best” or “fastest”.

## English (primary)

- The title and summary below come from `manifest.json` and `_locales/*/messages.json` in the uploaded ZIP. Edit those files and rebuild the ZIP to change either field; the dashboard is for the detailed description and other listing fields.
- **Title:** Tab Copier – Export Tabs to Markdown
- **Summary:** Copy selected Chrome tabs as Markdown, URLs, title + URL, or HTML links. Optional paid Pro features.
- **Detailed description:**

Save a research session or share a set of links in seconds. Tab Copier turns selected tabs from your current window or all open windows into clean text ready for notes, documents, email, or chat.

Features:

- Copy selected tabs from the current window or every open window.
- Choose Markdown links, URL-only, title + URL, or HTML-link output.
- Use up to 3 free copies daily, with up to 20 tabs in each copy.
- Upgrade through the Tab Copier website for unlimited copies and tab counts, tab group support, duplicate URL removal, and advanced Markdown styles.
- Choose unordered, numbered, or task-list Markdown output with Pro.
- Select individual tabs or select all eligible tabs in the chosen window scope.
- Filter tabs before copying and optionally exclude pinned tabs. Pro can also remove duplicate URLs.
- Remove common tracking parameters for cleaner shared links.
- Preview the selected output before copying.
- Copy one tab or multiple selected tabs.
- Open the popup with a customizable Chrome keyboard shortcut.
- Use the bundled interface translations offline.
- No account required. Purchases and purchase recovery use email confirmation. Tab titles, URLs, and copied text stay on your device.
- Pseudonymous usage events, including operating system and basic feature interactions, are sent to Mixpanel. The request IP address is used to infer country and location. Filter text and tab contents are not sent.

The `tabs` permission reads titles and URLs needed to create copy text; `tabGroups` reads group names for Pro group output. Those details are not sent to a server. `storage` saves preferences, local activation state, and a random analytics identifier. `clipboardWrite` and `offscreen` support copying, including from the right-click menu provided by `contextMenus`. `alarms` checks a pending purchase for a limited time. Access to `tab-copier.vercel.app` supports free-copy allowance, purchase, activation, and recovery; access to `api.mixpanel.com` sends the usage events described above. See https://tab-copier.vercel.app/privacy for the full privacy notice.

## Localized titles and summaries

| Locale | Title | Summary |
|---|---|---|
| 简体中文 | Tab Copier – 一键导出标签页链接 | 将选中的 Chrome 标签页复制为 Markdown、URL、标题加链接或 HTML。可选付费 Pro 功能。 |
| 繁體中文 | Tab Copier – 匯出分頁連結 | 將選取的 Chrome 分頁複製為 Markdown、URL、標題加連結或 HTML。可選付費 Pro 功能。 |
| 日本語 | Tab Copier – タブをMarkdownへ書き出し | 選択したChromeタブをMarkdown、URL、タイトル＋URL、HTMLリンクでコピー。有料のPro機能も選べます。 |
| 한국어 | Tab Copier – 탭을 Markdown으로 내보내기 | 선택한 Chrome 탭을 Markdown, URL, 제목 + URL 또는 HTML 링크로 복사하세요. 유료 Pro 기능도 선택할 수 있습니다. |
| Español | Tab Copier – Exportar pestañas a Markdown | Copia pestañas de Chrome como Markdown, URL, título + URL o enlaces HTML. Funciones Pro de pago opcionales. |
| Deutsch | Tab Copier – Tabs als Markdown exportieren | Ausgewählte Chrome-Tabs als Markdown, URLs, Titel + URL oder HTML-Links kopieren. Optionale kostenpflichtige Pro-Funktionen. |
| Français | Tab Copier – Exporter les onglets en Markdown | Copiez des onglets Chrome en Markdown, URL, titre + URL ou liens HTML. Fonctions Pro payantes en option. |
| Русский | Tab Copier – Экспорт вкладок в Markdown | Копируйте вкладки Chrome в Markdown, URL, название + URL или HTML-ссылки. Платные функции Pro по желанию. |
| ไทย | Tab Copier – ส่งออกแท็บเป็น Markdown | คัดลอกแท็บ Chrome ที่เลือกเป็น Markdown, URL, ชื่อ + URL หรือลิงก์ HTML พร้อมฟีเจอร์ Pro แบบชำระเงิน |
| Bahasa Melayu | Tab Copier – Eksport tab ke Markdown | Salin tab Chrome terpilih sebagai Markdown, URL, tajuk + URL atau pautan HTML. Ciri Pro berbayar pilihan. |
| Bahasa Indonesia | Tab Copier – Ekspor tab ke Markdown | Salin tab Chrome terpilih sebagai Markdown, URL, judul + URL, atau tautan HTML. Fitur Pro berbayar opsional. |
| Português (Brasil) | Tab Copier – Exportar abas para Markdown | Copie abas selecionadas do Chrome como Markdown, URLs, título + URL ou links HTML. Recursos Pro pagos opcionais. |

## Upload checklist

1. Upload `promo-tile-440x280.png` as the small promo tile.
2. Upload the five 1280×800 images in numeric order: `01-markdown-preview.png`, `02-urls-only.png`, `03-pro-tab-groups.png`, `04-html-links.png`, `05-pasted-markdown.png`. They use sample tabs and the 1.3 production popup markup/styles; the pasted Markdown is generated by the extension's output logic. See `screenshot-source.json`. Replace all older dashboard screenshots instead of mixing versions.
3. In the Store listing language dropdown, fill each locale. The `_locales` folders in this release make the locales selectable.
4. Fill the privacy practices form from the actual 1.3 data flows and https://tab-copier.vercel.app/privacy. Disclose local tab data handling, pseudonymous usage events, operating system, and IP-based location inference via Mixpanel; account for purchase email and payment records on the website. Data is not sold.
5. Set the public privacy policy URL to https://tab-copier.vercel.app/privacy after its updated content is deployed. Use the website as homepage and the support email or GitHub issues as the support destination.

## Suggested release note

Adds paid Pro passes with unlimited copying, tab group support, duplicate URL removal, and advanced Markdown styles. Website purchases can be activated in the extension through email confirmation. Free copying remains available with daily and per-copy limits.
