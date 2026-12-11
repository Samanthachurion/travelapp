// Paste your Google Maps API key between the quotes.
// It needs "Maps JavaScript API", "Geocoding API" and "Places API (New)" turned on.
// You can also leave this empty and paste the key into the app itself.
window.GOOGLE_MAPS_API_KEY = "AIzaSyDQNk9tu_jG8QHImLSs3GAsPsjN1hGIM78";

// Optional sign-in (Supabase Auth). Leave both empty and the app works exactly as before, signed out.
// From Supabase: Project Settings > API Keys. Use the project URL and the PUBLISHABLE key
// (starts with sb_publishable_, or the legacy "anon" key). NEVER the secret / service_role key:
// it bypasses all security rules. The app refuses to start sign-in if it sees one.
// Setup steps: docs/setup-supabase-auth.md
window.SUPABASE_URL = "https://pwlxdrfeavcdtpvilsbj.supabase.co";
window.SUPABASE_PUBLISHABLE_KEY = "sb_publishable_Ob1xqTI0MMaT9vKAHBbQbA_R8DzUgi0";

// Optional: your GetYourGuide partner ID, for the "Tickets and tours" links (free affiliate program, docs/pitch/affiliate-setup.md).
// It is a PUBLIC value, not a secret: it appears in every link. Letters and digits only, 4 to 20 characters (for example "AB12CD3").
// Leave it empty and the links still work, they just earn nothing.
window.GYG_PARTNER_ID = "";

// The Agent Console chat (agents.html). Off: everyone, the owner too, sees only the team list, with no "Get your team
// ready" checklist and no calls to /api/. Turn on (true) only after GITHUB_TOKEN and ANTHROPIC_API_KEY are set in Netlify.
window.AGENT_CHAT_ON = false;
