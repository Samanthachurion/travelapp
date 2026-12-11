# Set up GetYourGuide booking links (free)

The app already shows **Tickets and tours** links. Until you add your partner ID they work but earn nothing.

1. Go to https://partner.getyourguide.com and apply for a free partner account.
2. Wait for GetYourGuide to review your application. They approve applications by hand, so it can take a few days.
3. Sign in to the partner dashboard and find your **partner ID** (a short code of letters and digits, for example `AB12CD3`).
4. Put it in `config.js`, on the line `window.GYG_PARTNER_ID = "";`, between the quotes. Or tell Claude the ID: it is public (it
   appears in every link), so it is safe to share in chat.
5. Deploy as usual. Open a stop on https://tripsg.netlify.app, tap **Tickets and tours**, and check that the address in the new tab ends
   with `partner_id=` and your ID. Also check that GetYourGuide's search page shows results for the place.
6. Add your tax and payment details in the GetYourGuide dashboard so you can be paid. Enter them only there, never in chat or in the repo.

Good to know:

- **Cookie:** GetYourGuide credits you for bookings made within 31 days after someone taps your link, in the same browser.
- **Installed GetYourGuide app:** if a traveler's phone opens the link in the GetYourGuide app, the sale is not credited to you.
  Only the website counts.
- **Commission:** at least 8%, as of December 2026 (partner.getyourguide.support).
- **Disclosure:** the app already says next to every link that you may earn a commission at no extra cost to the traveler. Keep that line.
- **An ID that doesn't look right** (symbols, fewer than 4 or more than 20 characters) is ignored, and links go out without it.
