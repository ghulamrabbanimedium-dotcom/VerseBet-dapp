# VerseBet - Decentralized Casino on Polygon

## Overview

VerseBet is a premium decentralized casino platform on Polygon featuring four games (Crash Pro, Lucky Pot, Price Bet, Dice Roll) using $VERSE tokens. The platform supports MetaMask and WalletConnect v2 wallet integration, working on custom domain (versebet.live) with persistent wallet connection.

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend Architecture
- **Framework**: Vanilla JavaScript (client/index.html single-page app)
- **Wallet Integration**: ethers.js v5.7.2, WalletConnect v2, MetaMask
- **Real-time**: Socket.IO for live game updates
- **Styling**: Custom CSS with CSS variables for theming
- **Fonts**: Orbitron (headings) and Inter (body) via Google Fonts

### Backend Architecture
- **Runtime**: Node.js with Express
- **Language**: TypeScript (compiled with tsx for development)
- **Real-time**: Socket.IO for crash game, price bet, and pot game broadcasts
- **Database ORM**: Drizzle ORM with PostgreSQL dialect
- **Provably Fair**: Server-side seed generation with SHA256 hashing

### Project Structure
```
├── client/
│   └── index.html    # Single-page app with all games
├── server/
│   ├── db.ts         # Database connection
│   ├── routes.ts     # API + Socket.IO handlers + game loops
│   ├── storage.ts    # Data access layer
│   └── index.ts      # Server entry point
├── shared/
│   └── schema.ts     # Drizzle database schema
└── migrations/       # Drizzle database migrations
```

### Games
1. **Crash Pro**: Multiplayer crash game with provably fair results, server-side auto-cashout
2. **Lucky Pot**: Lottery-style pot game with multiple players
3. **Price Bet**: BTC price prediction game (up/down)
4. **Dice Roll**: Provably fair dice game with configurable target

### Data Flow
1. Users connect wallet (MetaMask/WalletConnect)
2. Balance stored as wei strings in PostgreSQL
3. Bets deducted server-side, wins credited automatically
4. Real-time updates via Socket.IO
5. All wallet addresses normalized to lowercase

### Database Schema
- **users**: id, walletAddress (lowercase), balance (wei string)
- **transactions**: id, walletAddress, type, amount, game, txHash
- **crash_results**: Provably fair game history with seeds
- **dice_bets**: Dice game history with provably fair data

### Key Design Decisions
- **Address Normalization**: All wallet addresses stored/queried as lowercase
- **Wei Strings**: Balances stored as BigInt-compatible strings (18 decimals)
- **Server-side Auto-Cashout**: Crash game checks target multipliers on server to prevent latency losses
- **Bet Debouncing**: isSubmitting flags prevent duplicate API calls from rapid clicks
- **Relative URLs**: All API calls use relative paths for custom domain support

## Recent Changes (Jan 2026)

### Sync & Debouncing Fixes
- Added `isSubmitting` flag to play() function for crash/price/pot games
- Added `diceIsSubmitting` flag to placeDiceBet() for dice game
- Prevents "Success and Failed" toasts appearing simultaneously

### Server-side Auto-Cashout
- Game loop now checks activeBets for targetMultiplier
- Auto-cashout processed on server before client can lose to latency
- Broadcasts `autoCashout: true` flag to clients

### Address Normalization
- All wallet address queries use `.toLowerCase()`
- Dice history endpoint normalizes address parameter
- Balance API normalizes addresses in responses

### API Sync
- All frontend API calls use relative URLs (no hardcoded domains)
- Works correctly on versebet.live custom domain

## External Dependencies

### Blockchain
- **Polygon Mainnet**: Primary chain
- **VERSE Token**: 0xc708D6F2153933DAA50B2D0758955Be0A93A8FEc
- **VerseVaultV3**: 0x1333BEE6504C838ee9ca643a60Ff9fba0b31F64e (withdrawals)

### Database
- **PostgreSQL**: Primary database via DATABASE_URL
- **Drizzle ORM**: Type-safe database queries

### Secrets Required
- `DATABASE_URL`: PostgreSQL connection string
- `SESSION_SECRET`: Express session secret
- `VAULT_PRIVATE_KEY`: Signs withdrawal vouchers
- `REOWN_PROJECT_ID`: WalletConnect v2 project ID
