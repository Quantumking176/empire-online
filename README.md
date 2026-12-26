# Empire Online — Multiplayer Business Tycoon

A mobile-first Web App (PWA) inspired by *Business Empire: RichMan* with real-time multiplayer systems built in.

## Features Included (Fast MVP)
- **Earnings (Clicker)**: Virtual debit card UI, tap-to-earn with floating feedback, level progression bar increasing `$/click`, live passive income display.
- **Business (10 slots)**: All 11 categories (*Shop, Taxi, Shipping, Factory, Construction, Car Dealership, IT Company, Bank, Sports Club, Oil & Gas, Airlines*) with upgrades/stages, plus **Bank deposit/loan interest rate sliders** and **5 Business Mergers** (*Clothing Brand, Hotel Industry, Space Agency, Blockchain Platform, Holding Company*).
- **Investing**:
  - **Stocks**: 16 public companies with live interactive line charts, 3-hour dividend yields, *Stable income* & *Growth potential* picks, sorting chips, **shared room share pools**, and **trade price impact**.
  - **Real Estate**: 12 global properties with hourly rental income, **exclusive room ownership**, and **buyout offers** when owned by rivals.
  - **Crypto**: 10 coins with live fluctuating charts and filters.
- **Items & Prestige**: Garage (*Car Showroom*), Hangar (*Aircraft Shop*), Harbor (*Yacht Shop*), exclusive *Islands*, *NFTs*, *Collections* (*Coins, Paintings, Unique Items, Retro Cars, Jewels, Stamps*), and **5 Insignias** (*RichMan, Investor, Business Empire, Monopoly, The Owner*).
- **Profile**: Total Fortune breakdown across 8 color-coded categories, live **Forbs List** (real players + optional AI rivals), and full Statistics / Earnings breakdown.
- **Multiplayer Hub**:
  - **Instant Local Demo Mode** with 3 live AI rival tycoons (*Elena V., Marcus K., Ravi S.*) competing on the same stock pool, real estate, banks, and auctions.
  - **Online Friend Rooms** via Firebase Realtime Database REST API (zero-server free tier!).
  - **Live Auctions**, **Player-to-Player Wire Transfers**, **Player Bank Deposits & Loans**, and **Buyout Offers**.

## Play Right Now (No Install Needed)
Serve the folder locally:
```bash
cd empire-online
python3 -m http.server 8080
```
Then open `http://localhost:8080` on your phone/browser (or tap **Add to Home Screen**).

## Enable Online Multiplayer With Friends (Free, ~2 Minutes)
1. Go to [Firebase Console](https://console.firebase.google.com/) and create a free project.
2. Open **Build → Realtime Database → Create Database** (start in test mode for friends, or configure room rules).
3. Copy the database URL (looks like `https://your-project-default-rtdb.firebaseio.com`).
4. In **Empire Online**, tap the top-left **Room Pill** → paste your Firebase URL → tap **Save & Enable Online** → **Create Online Room** and share the room code or invite link (`?room=EMP-XXXX`) with your friends!

## Free Online Hosting
Upload the `empire-online` folder directly to **GitHub Pages**, **Netlify Drop**, or **Vercel** so friends can open it from anywhere on Android/iOS.
