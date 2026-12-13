# Manual check: Instagram and Facebook in-app browsers (10 minutes)

Why: most of your Meta ad traffic opens inside the Instagram or Facebook app, not Chrome.
These browsers are the old "WebView" kind. They can break buttons, forms and tracking.
Automated tests cannot run them, so do this once on a real phone (Android and, if you can, iPhone).

How to open: send the link `https://buyntryy.com/?utm_source=qa` to yourself in an Instagram DM
(or post it in a Facebook Messenger chat), then tap it. It opens inside the app.

Do each step. Write PASS or FAIL. Take a screenshot of any FAIL.

1. Home page loads in under about 5 seconds, no sideways scrolling, images show.
2. Tap a category, then a product. Photos swipe, price shows as Rs, no overlapping text.
3. Tap "Order with COD" (add to cart). Cart opens, quantity + and - work.
4. Go to checkout. Keyboard opens for name, phone, address without hiding the "Place order" button.
5. Type the phone as 0300 1234567. Pick province and city. No field jumps or gets stuck.
6. Press Place order once. Do NOT double tap. You get the thank-you page with an order number.
   (Use a real small test order only if you will cancel it right after. Or stop before this step.)
7. Press the phone Back button on checkout. You return to the cart or product, not a blank page.
8. Tap the WhatsApp / call button in the footer. WhatsApp opens (or asks to open) with a chat to your number.
9. Rotate the phone sideways and back. Layout stays fine.
10. Close the in-app browser and open the link again. Cart still has your item.

Tracking check (needs Meta Events Manager open on your computer, Test Events tab, with your test code):
11. Open the product page in the in-app browser: "ViewContent" appears once.
12. Add to cart: "AddToCart" appears once.
13. Open checkout: "InitiateCheckout" appears once.
14. Place the order: "Purchase" appears once, value = order total in PKR, and shows as "Deduplicated"
    (browser + server) or only one event.

Common problems to look for: the keyboard covers the Place order button, the Back button closes the
whole browser, the page is blank until you scroll, WhatsApp button does nothing, double events.
