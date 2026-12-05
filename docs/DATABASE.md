# Kobji Dubiye — Database ER Diagram & Data Dictionary

All monetary amounts are stored in **paise** (`Int`, 1 INR = 100 paise) and all timestamps are stored in **UTC** (`DateTime`), rendered in `Asia/Kolkata` on the client.

## Entity Relationship Diagram

```mermaid
erDiagram
    User ||--o{ OtpToken : has
    User ||--o{ RefreshToken : has
    User ||--o{ Address : owns
    User ||--o| Vendor : "registers as"
    User ||--o| DeliveryAgent : "registers as"
    User ||--o| Cart : owns
    User ||--o{ Order : places
    User ||--o{ DailySubscription : subscribes
    User ||--o{ PartyEvent : creates
    User ||--o{ Ticket : raises
    User ||--o{ Notification : receives
    User ||--o{ AuditLog : performs
    User ||--o{ ChangeRequest : requests

    ServiceZone ||--o{ Address : contains
    ServiceZone ||--o{ Vendor : serves
    ServiceZone ||--o{ DeliveryAgent : assigns
    ServiceZone ||--o{ DeliveryFeeRule : configures
    ServiceZone ||--o{ Order : scopes
    ServiceZone ||--o{ DailySubscription : scopes
    ServiceZone ||--o{ PartyEvent : scopes

    Vendor ||--o{ VendorDocument : uploads
    Vendor ||--o{ Menu : builds
    Vendor ||--o{ Thali : offers
    Vendor ||--o{ DailyAvailability : tracks
    Vendor ||--o{ Order : fulfills
    Vendor ||--o{ DailyPlan : assigned
    Vendor ||--o{ PartyBid : bids

    CatalogCategory ||--o{ CatalogDish : groups
    CatalogDish ||--o{ MenuItem : "included in"
    CatalogDish ||--o{ PartyItem : "requested in"

    Menu ||--o{ MenuItem : contains
    Menu ||--o{ DailyAvailability : tracks
    Thali ||--o{ DailyAvailability : tracks
    Cart ||--o{ CartItem : holds
    Thali ||--o{ CartItem : "added to"

    Order ||--o{ OrderItem : contains
    Order ||--o{ OrderStatusHistory : logs
    Order ||--o{ Payment : "paid via"
    Order ||--o| DeliveryAssignment : "delivered by"

    DailySubscription ||--o{ DailyPlan : schedules
    DailySubscription ||--o{ Payment : "paid via"
    DailyPlan ||--o{ DailySelection : preferences
    DailyPlan ||--o| Order : generates

    PartyEvent ||--o{ PartyItem : requires
    PartyEvent ||--o{ PartyBid : receives
    PartyEvent ||--o{ Payment : "paid via"
    PartyEvent ||--o| Order : generates

    Payment ||--o{ PaymentRecord : settles

    DeliveryAgent ||--o{ AgentDocument : uploads
    DeliveryAgent ||--o{ AgentVehicle : registers
    DeliveryAgent ||--o{ DeliveryAssignment : accepts
    DeliveryAgent ||--o{ AgentLocationPing : streams
    DeliveryAgent ||--o{ AgentEarning : earns

    DeliveryAssignment ||--o{ DeliveryVerificationCode : secures
    DeliveryAssignment ||--o{ AgentLocationPing : tracks
    DeliveryAssignment ||--o| AgentEarning : yields

    Ticket ||--o{ TicketMessage : contains
```

## Short Data Dictionary

| Domain                   | Tables                                                                                                                                  | Purpose & Key Rules                                                                                                                                                                                  |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Auth & Users**         | `User`, `OtpToken`, `RefreshToken`                                                                                                      | Stores all 4 roles (`CUSTOMER`, `VENDOR`, `DELIVERY_AGENT`, `ADMIN`), account approval status, 6-digit email OTPs (10-min expiry, 5 max attempts), and hashed refresh tokens.                        |
| **Zones & Addresses**    | `ServiceZone`, `Address`                                                                                                                | Active service zones (`RADIUS` for launch at Shukhobrishti, `POLYGON` reserved for future GeoJSON). All customer, vendor, and agent addresses link to an active zone with lat/lng.                   |
| **Config & Pricing**     | `SystemConfig`, `DeliveryFeeRule`                                                                                                       | Stores platform margin % (default 10%), UPI payee ID, Daily/Ad-hoc flat fees, cut-off/bidding windows, and Party distance+transport mode rate cards.                                                 |
| **Vendors & Catalog**    | `Vendor`, `VendorDocument`, `CatalogCategory`, `CatalogDish`, `Menu`, `MenuItem`, `Thali`, `DailyAvailability`                          | Vendor KYC/FSSAI/bank details (locked after submit), admin-managed master catalog, vendor menus & thalis with approval status, and per-day stock counts.                                             |
| **Cart & Orders**        | `Cart`, `CartItem`, `Order`, `OrderItem`, `OrderStatusHistory`                                                                          | Customer thali cart, unified `Order` table (`ADHOC`, `DAILY`, `PARTY`) storing both vendor subtotal and customer-facing marked-up prices, plus immutable forward-only/admin-reversal status history. |
| **Daily Subscriptions**  | `DailySubscription`, `DailyPlan`, `DailySelection`                                                                                      | Monthly upfront-billed meal plans with per-day/meal vendor & menu selection, food preference checkboxes (`VEG`, `EGG`, `FISH`, `CHICKEN`, `MUTTON`), skip flag, and cut-off enforcement.             |
| **Party Auctions**       | `PartyEvent`, `PartyItem`, `PartyBid`                                                                                                   | Event catering requests with 7-day lock enforcement, reverse-auction bidding window, per-guest vendor bids, transport mode recommendation, and winning bid -> order conversion.                      |
| **Payments**             | `Payment`, `PaymentRecord`                                                                                                              | UPI QR payloads, customer-submitted UTR/reference numbers, admin verification states (`AWAITING_PAYMENT` through `REFUNDED`), and refund/payout ledger records.                                      |
| **Delivery**             | `DeliveryAgent`, `AgentDocument`, `AgentVehicle`, `DeliveryAssignment`, `DeliveryVerificationCode`, `AgentLocationPing`, `AgentEarning` | Agent onboarding (Staff vs Third-party), 2-min assignment offers, single-use hashed pickup/delivery codes, consented GPS pings with 30-day `retainUntil`, and per-delivery earnings.                 |
| **Support & Governance** | `Ticket`, `TicketMessage`, `Notification`, `AuditLog`, `ChangeRequest`                                                                  | Support tickets & threads, multi-channel notifications, full admin/status audit trail, and locked profile change requests.                                                                           |
