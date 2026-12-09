# Tawk.to chat - progress
Branch: feature/tawk-chat (from main). Never push main.
Done: TawkChat component (packages/shared/components/layout/tawk-chat.tsx), mounted in apps/storefront/app/layout.tsx; .env.example; floating WhatsApp button removed (packages/shared/components/shop/shop-whatsapp-button.tsx deleted, app-chrome.tsx + globals.css cleaned).
Decisions: lazyOnload, loads once (latched); hidden on /checkout and /order*; if first page is checkout it loads only after reaching another page; mobile bubble raised 84px over sticky bar.
Left: lint, typecheck, tests, build, push, preview check.
