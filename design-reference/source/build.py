from pathlib import Path
import json
p=Path(__file__).parent
s=(p/'index.html').read_text()
for n in ['styles.css','auth.css','screens.css']:
    s=s.replace(f'<link rel="stylesheet" href="{n}">',f'<style>{(p/n).read_text()}</style>')
for n in ['tokens.js','auth-art.js','google.js','screens.js']:
    s=s.replace(f'<script src="{n}"></script>',f'<script>{(p/n).read_text()}</script>')
s=s.replace('<a href="design-system.html" target="_blank" rel="noopener">Open full design system ↗</a>', '<button class="btn secondary" data-action="open-design-system">Open full design system ↗</button>')
s=s.replace("case'viewer-state':", "case'open-design-system':{const url=URL.createObjectURL(new Blob([designSystemSource],{type:'text/html'}));window.open(url,'_blank','noopener');break;}case'viewer-state':")
embedded=json.dumps((p/'design-system.html').read_text()).replace('</','<\\/')
s=s.replace('<script>const screens=', '<script>const designSystemSource='+embedded+';\nconst screens=')
(p/'Mudra-All-Screens.html').write_text(s)
