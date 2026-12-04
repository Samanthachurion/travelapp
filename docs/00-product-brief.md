# 00. Product brief

This is the product context every agent should read first. It comes from the Problem Aware customer avatar ("Dani") and the app idea prompt written on Dec 3 and 4, 2026.

## The problem

People who love to travel save dozens of places in many spots: Google Maps lists, Instagram saves, the Notes app, screenshots and emails. Then they spend hours checking, one place at a time, which places are close to each other, which days they open, and at what hours. After that they still fit everything into days by hand.

Even with all that work they zigzag across the city, arrive at closed doors, and miss famous or historic places that were right on their route.

## Who it is for

- **Main user:** Dani, 37, owns a 7 person marketing studio in Tampa. Travels 3 to 4 times a year (family, client visits, one team retreat). Plans trips around food markets and local restaurants, takes a lot of photos. Organized, short on time, hates wasting a day.
- **Second user:** small businesses that plan team retreats and client trips.
- **Her words:** "I have 40 places saved and I still don't know what we're doing on Tuesday." "Is it open Monday?" "Is it walkable?" "Group it by neighborhood."
- **Price tolerance:** $5 to $12 a month, $30 to $60 a year, or up to $20 for one trip.

## The promise

Drop in your list of places and get a day by day plan in minutes: grouped by neighborhood, ordered to cut travel time, and scheduled around opening hours, with trending, historic and important places along the route plus spots that match your hobbies.

## MVP features

1. **Import places:** paste names, addresses or Google Maps links, or upload a CSV. Match each to a real place. Show the ones that could not be matched.
2. **Trip setup:** destination, dates, hotel, how they get around, pace, day start and end times, interests.
3. **Grouping and scheduling:** cluster by proximity, assign clusters to days when places are open, order stops, fit visits into opening hours with meal breaks, explain conflicts in plain words.
4. **Discovery along the route:** nearby trending, historic and interest based suggestions, each with a reason and one tap to add. No sponsored suggestions.
5. **Easy editing:** drag and drop between days (with a non drag alternative), lock a place to a time, a clear "Add to plan" button.
6. **One view:** map and timeline per day with places, lodging and transport.
7. **Share and export:** share link, PDF, calendar export, open the day route in Google Maps, works offline during the trip.
8. **Business plan:** shared team trips with roles and templates.

## Success measures

Time from import to first full plan (target under 5 minutes), percent of places scheduled with no conflicts, suggestions added per trip, trips shared or exported, free to paid conversion.

## Delivery decisions already made by the owner

- Mobile friendly web app that installs on phones (a PWA).
- Hosted on Netlify: static site plus Netlify Functions.
- An Agent Console inside the deployed app (see [04-agent-console.md](04-agent-console.md)).
