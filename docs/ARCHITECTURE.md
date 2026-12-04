# FOREX TRADING JOURNAL

# SOFTWARE REQUIREMENTS SPECIFICATION (SRS)

**Document:** Phase 2 — Requirements Engineering
**Version:** 1.0
**Status:** Working Baseline
**Product:** Forex Trading Journal — Web and Mobile Application
**Target Users:** Forex Traders

---

# 1. INTRODUCTION

## 1.1 Purpose

This document defines the functional and non-functional requirements of the Forex Trading Journal platform.

It serves as the primary reference for designing, developing, testing and maintaining the application.

The platform aims to help Forex traders record trading activities, manage multiple trading accounts, analyze performance, evaluate trading strategies, monitor risk and improve trading behavior.

## 1.2 Product Vision

Develop a comprehensive trading journal that allows traders to manage their entire trading activity from one platform.

The platform should go beyond basic trade recording by providing meaningful performance analytics, risk monitoring, psychological analysis and intelligent trading insights.

## 1.3 Product Scope

The system shall provide:

1. User authentication and profile management.
2. Multiple trading account management.
3. Manual trade recording.
4. Broker-based trade importing.
5. Trading strategy management.
6. Trading dashboards.
7. Performance analytics.
8. Risk management.
9. Psychological and behavioral journaling.
10. Trading calendar.
11. Prop firm evaluation tracking.
12. Reports and exports.
13. Intelligent trading assistance.
14. Administrative functionality.

## 1.4 Target Platforms

- Web application.
- Mobile application.

The interface shall adapt to desktop, tablet and mobile screen sizes.

---

# 2. SYSTEM USERS AND ROLES

## 2.1 Trader

The trader is the primary user.

The trader shall be able to:

- Register and authenticate.
- Manage personal information.
- Create multiple trading accounts.
- Record and manage trades.
- Create personal trading strategies.
- Record daily journal entries.
- Upload trade screenshots.
- Monitor trading performance.
- Analyze trading behavior.
- Configure risk limits.
- Track prop firm challenges.
- Generate reports.
- Access intelligent trading insights.

## 2.2 Administrator

The administrator manages platform-level functionality.

Responsibilities include:

- Managing user accounts.
- Monitoring system activity.
- Managing platform configuration.
- Managing supported broker integrations.
- Monitoring system health.
- Handling platform-level issues.

Administrators shall not automatically have unrestricted access to private trading information.

---

# 3. ACCOUNT MANAGEMENT

**FR-001: Multiple Trading Account Management**

## 3.1 Account Structure

A single user profile shall support multiple trading accounts.

Supported account types:

- Live account.
- Demo account.
- Prop firm challenge account.
- Prop firm funded account.

## 3.2 Account Information

Each account shall contain:

| Field            | Description                      |
| ---------------- | -------------------------------- |
| Account name     | User-defined account name        |
| Account type     | Live, demo, challenge or funded  |
| Broker/prop firm | Associated provider              |
| Starting balance | Initial account balance          |
| Currency         | Account base currency            |
| Risk limits      | Account-specific risk settings   |
| Creation date    | Account creation date            |
| Status           | Current account lifecycle status |

## 3.3 Account Independence

Each account shall maintain independent:

- Trade history.
- Starting balance.
- Currency.
- Risk settings.
- Performance statistics.
- Account-specific reports.

Information belonging to one account must not accidentally be mixed with another account's records.

## 3.4 Account Operations

Users shall be able to:

- Create accounts.
- View accounts.
- Edit account information.
- Switch between accounts.
- Archive accounts.
- Delete accounts subject to data-integrity safeguards.

## 3.5 Account Status

Account status shall be independent of account type.

Possible statuses:

- Active.
- Passed.
- Failed.
- Suspended.
- Archived.

Historical trading records must remain available when an account changes status.

## 3.6 Aggregated Account View

The system shall provide a combined view of multiple accounts.

Users shall be able to:

- View combined trading performance.
- Compare accounts.
- Filter accounts.
- Exclude selected accounts from aggregated reports.

Monetary values from different currencies must not be added without an explicit currency-conversion process.

---

# 4. TRADE MANAGEMENT

**FR-003: Trade Recording and Management**

## 4.1 Purpose

The system shall allow traders to record, view, edit, delete, organize and analyze trading activities.

Every trade shall belong to a specific trading account.

## 4.2 Trade Recording Methods

The system shall support:

1. Manual trade entry.
2. Automatic broker/platform import.

Both methods shall use a common trade data structure.

Imported trades may contain additional technical information.

## 4.3 Manual Trade Entry

### Required fields

| Field           | Description                       |
| --------------- | --------------------------------- |
| Trading account | Account associated with the trade |
| Trade date      | Date of execution                 |
| Currency pair   | E.g. EUR/USD                      |
| Position        | Buy or Sell                       |
| Net result      | Monetary profit or loss           |

The net result shall determine the trade outcome:

- Positive amount: Win.
- Negative amount: Loss.
- Zero: Break-even.

Users shall not need to separately select Win or Loss when entering a monetary result.

### Optional fields

| Field            | Description                        |
| ---------------- | ---------------------------------- |
| Entry price      | Opening price                      |
| Exit price       | Closing price                      |
| Lot size         | Trading volume                     |
| Stop loss        | Initial stop-loss price            |
| Take profit      | Initial take-profit price          |
| Commission       | Trading commission                 |
| Swap             | Overnight financing charge         |
| Trading session  | Asian, London, New York or overlap |
| Strategy         | Associated user-created strategy   |
| Trade grade      | User's assessment                  |
| Entry confidence | Confidence before entering         |
| Screenshots      | Images associated with the trade   |
| Notes            | Additional observations            |

All technical fields shall remain optional for manual trade entry.

Missing information must not be interpreted as zero.

## 4.4 Open and Closed Trades

The system shall support:

**Open trades:**

- Position has not been closed.
- Final realized result is pending.
- Available information may be updated.

**Closed trades:**

- Position has been closed.
- Final net monetary result is recorded.
- Included in closed-trade performance statistics.

The default manual recording workflow shall prioritize closed trades.

## 4.5 Trade Psychology

Each trade may include:

- Emotions before entry.
- Emotions during the trade.
- Emotions after the trade.
- Entry confidence.
- Mistakes committed.
- Trading-plan compliance.
- Lessons learned.

Users may provide structured selections and additional written notes.

## 4.6 Trade Screenshots

Users shall be able to upload multiple screenshots for each trade.

Screenshot categories:

1. Before entry.
2. Entry.
3. During trade.
4. Exit.
5. Post-trade analysis.

The system shall support:

- Multiple image uploads.
- Image previews.
- Image viewing.
- Individual image deletion.
- Image categorization.
- Persistent association with the corresponding trade.

Editing other trade information must not accidentally remove existing screenshots.

## 4.7 Trade Operations

Users shall be able to:

- Create trades.
- View trade details.
- Edit trades.
- Delete trades.
- Search trades.
- Filter trades.
- Sort trades.
- Duplicate trade records.
- View associated screenshots.

Deletion shall require confirmation.

## 4.8 Trade History

The trade-history interface shall display:

- Date.
- Currency pair.
- Position.
- Result.
- Strategy.
- Account.
- Trade status.

Selecting a trade shall open its complete details.

## 4.9 Trade Filtering

Supported filters:

- Account.
- Date range.
- Currency pair.
- Buy/Sell.
- Win/Loss/Break-even.
- Strategy.
- Trading session.
- Trade grade.
- Psychology.
- Rule compliance.

Multiple filters shall be combinable.

## 4.10 Trade Data Integrity

- Every trade shall have a unique identifier.
- Every trade shall belong to an existing account.
- Imported trades shall retain external identifiers.
- Duplicate imports shall be prevented.
- Editing shall update relevant statistics.
- Deleting shall update subsequent calculations.
- Account currency shall determine the interpretation of monetary results.

---

# 5. DASHBOARD

**FR-004: Trading Dashboard**

## 5.1 Dashboard Types

The platform shall provide two dashboard levels.

### Individual Account Dashboard

Displays the performance of the currently selected account.

### Aggregated Dashboard

Displays combined performance across selected accounts.

## 5.2 Dashboard Metrics

The dashboard shall display:

1. Starting balance.
2. Current balance.
3. Net profit/loss.
4. Win rate.
5. Total trades.
6. Profit factor.
7. Average winning trade.
8. Average losing trade.
9. Equity curve.
10. Daily performance.
11. Recent trades.
12. Strategy performance.
13. Risk statistics.
14. Trading activity.
15. Trading calendar.

## 5.3 Dashboard Filters

Users shall be able to filter dashboard information by:

- Account.
- Date range.
- Currency pair.
- Strategy.
- Trading session.

The dashboard shall update according to the selected filters.

## 5.4 Aggregated Dashboard Rules

The aggregated dashboard shall support multiple accounts.

When accounts use different currencies, the system shall use an identified reporting currency and applicable exchange rates.

It shall not simply add incompatible monetary amounts.

---

# 6. STRATEGY MANAGEMENT

**FR-005: User-Defined Trading Strategies**

## 6.1 Strategy Creation

Users shall create their own trading strategies.

The platform shall not force traders to use a fixed list of predefined strategies.

## 6.2 Strategy Information

Each strategy shall contain:

- Strategy name.
- Description.
- Trading rules.
- Entry conditions.
- Exit conditions.
- Risk-management rules.
- Applicable currency pairs.
- Applicable trading sessions.
- Strategy status.

## 6.3 Strategy Operations

Users shall be able to:

- Create strategies.
- Edit strategies.
- View strategies.
- Delete strategies.
- Archive strategies.
- Associate strategies with trades.

## 6.4 Strategy Ownership

Strategies shall belong to the user's profile rather than an individual trading account.

The same strategy shall be usable across multiple accounts.

## 6.5 Strategy Analytics

The platform shall calculate and display strategy-specific:

- Total trades.
- Winning trades.
- Losing trades.
- Win rate.
- Net profit/loss.
- Profit factor.
- Average win.
- Average loss.
- Performance over time.

Deleting a strategy must not erase historical trade records.

---

# 7. PSYCHOLOGY AND DAILY JOURNALING

**FR-006: Behavioral Analysis and Daily Journal**

## 7.1 Trade Psychology

The system shall allow traders to record psychological information associated with individual trades.

Information includes:

- Pre-trade emotions.
- During-trade emotions.
- Post-trade emotions.
- Entry confidence.
- Mistakes.
- Trading-plan compliance.
- Lessons learned.

## 7.2 Daily Journal

The platform shall provide a separate daily journaling feature.

Each daily entry may contain:

| Field                  | Description                        |
| ---------------------- | ---------------------------------- |
| Date                   | Journal date                       |
| Trading account        | Associated account                 |
| Trading goals          | Daily objectives                   |
| Market observations    | Market conditions and observations |
| Emotions               | Daily emotional state              |
| Performance reflection | Daily trading review               |
| Mistakes               | Identified mistakes                |
| Lessons                | Lessons learned                    |
| Screenshots            | Supporting images                  |
| Notes                  | Additional reflections             |

## 7.3 Daily Journal Rules

- Daily entries shall be optional.
- Users shall be able to journal without recording trades.
- No-trade days shall be supported.
- Entries shall be associated with a specific account.
- Users shall be able to edit and delete entries.
- Screenshots shall be supported.

---

# 8. RISK MANAGEMENT

**FR-007: Risk Monitoring**

## 8.1 Risk Configuration

Users shall be able to define account-specific risk limits.

Supported settings:

- Maximum risk per trade.
- Maximum daily loss.
- Maximum weekly loss.
- Maximum overall drawdown.
- Maximum trades per day.
- Maximum consecutive losses.
- Risk/reward targets.

## 8.2 Risk Monitoring

The platform shall monitor recorded trading activity against configured limits.

It shall provide warnings when:

- Risk limits are approached.
- Daily loss limits are reached.
- Weekly loss limits are reached.
- Drawdown limits are approached or breached.
- Consecutive-loss limits are reached.

## 8.3 Risk Analytics

The system shall provide:

- Drawdown analysis.
- Risk-per-trade analysis.
- Risk/reward analysis.
- Loss distribution.
- Consecutive losses.
- Daily and weekly loss analysis.
- Risk-limit compliance.

The platform shall distinguish journal-based warnings from restrictions enforced by an actual broker or prop firm.

---

# 9. ANALYTICS AND REPORTING

**FR-008: Advanced Trading Analytics**

The platform shall provide seven major analytics sections.

## 9.1 Performance Analytics

Metrics:

- Total net profit/loss.
- Gross profit.
- Gross loss.
- Win rate.
- Loss rate.
- Profit factor.
- Average win.
- Average loss.
- Total trades.
- Best trade.
- Worst trade.
- Equity curve.
- Performance over time.

## 9.2 Risk Analytics

Metrics:

- Maximum drawdown.
- Average drawdown.
- Risk per trade.
- Risk/reward.
- Consecutive losses.
- Daily loss.
- Weekly loss.
- Risk-limit violations.

## 9.3 Strategy Analytics

Analyze performance by strategy.

Compare:

- Win rates.
- Net profit.
- Profit factor.
- Average win/loss.
- Trade frequency.
- Performance over time.

## 9.4 Psychology and Behavior Analytics

Analyze:

- Emotional patterns.
- Common trading mistakes.
- Rule compliance.
- Performance under different emotional conditions.
- Relationship between trading behavior and outcomes.

## 9.5 Time Analysis

Analyze trading performance by:

- Hour.
- Day of the week.
- Trading session.
- Month.
- Time period.

## 9.6 Account Comparison

Compare multiple trading accounts.

Supported metrics:

- Net profit/loss.
- Win rate.
- Profit factor.
- Drawdown.
- Total trades.
- Performance over time.

## 9.7 Prop Firm Analytics

Analyze:

- Challenge progress.
- Profit target progress.
- Daily drawdown.
- Overall drawdown.
- Funded account performance.
- Rule compliance.
- Challenge success/failure history.

## 9.8 Reporting Filters

Reports shall support:

1. Account.
2. Date range.
3. Currency pair.
4. Position type.
5. Trade result.
6. Strategy.
7. Evaluation stage.
8. Trading session.
9. Psychology.
10. Rule compliance.

Filters shall be combinable and searchable.

Irrelevant filters should be hidden in the applicable context.

## 9.9 Reporting Rules

- Individual account reports shall use the selected account's records.
- Aggregated reports shall support multiple accounts.
- Date-range filtering shall apply consistently.
- Missing data shall not be treated as zero.
- Metrics shall identify insufficient data.
- Currency conversion shall be handled explicitly.

---

# 10. TRADING CALENDAR

**FR-009: Trading Activity Calendar**

## 10.1 Calendar Views

The platform shall provide:

1. Individual account calendar.
2. Aggregated calendar.

## 10.2 Calendar Information

Each calendar day shall display:

- Daily net profit/loss.
- Daily trade count.
- Trading activity.
- No-trade days.

## 10.3 Calendar Interaction

Users shall be able to:

- Navigate between months.
- Select dates.
- Click a date to view its trades.
- Access daily journal entries.
- Review daily performance.

## 10.4 Calendar Summary

The calendar shall include:

- Weekly total net P/L column.
- Monthly total net P/L.
- Daily net P/L.
- Daily trade count.

No-trade days must be distinguishable from days with missing information.

---

# 11. BROKER INTEGRATION

**FR-010: Broker and Trading Platform Integration**

## 11.1 Purpose

The platform shall support importing trading information from compatible brokers and trading platforms.

## 11.2 Integration Features

Users shall be able to:

- Connect supported accounts.
- Import historical trades.
- Synchronize new trades.
- Trigger manual synchronization.
- View synchronization status.
- Review import errors.

## 11.3 Imported Information

Where supported by the broker:

- Trading account.
- Currency pair.
- Position.
- Entry price.
- Exit price.
- Lot size.
- Stop loss.
- Take profit.
- Commission.
- Swap.
- Profit/loss.
- Opening time.
- Closing time.
- External transaction identifier.

## 11.4 Data Integrity

- Duplicate imports shall be prevented.
- Imported records shall retain external identifiers.
- Import errors shall be reported.
- Partial closes and multiple executions shall be handled consistently.
- Synchronization shall not overwrite valid user information without appropriate rules.

---

# 12. PROP FIRM MANAGEMENT

**FR-011: Prop Firm Challenge and Funded Account Tracking**

## 12.1 Supported Account Types

- Prop firm challenge.
- Prop firm funded account.

## 12.2 Account Configuration

The user shall be able to configure:

- Prop firm name.
- Challenge type.
- Initial balance.
- Profit target.
- Daily drawdown limit.
- Maximum overall drawdown.
- Minimum trading days.
- Maximum trading days, if applicable.
- Evaluation stage.
- Account status.

## 12.3 Evaluation Tracking

The system shall track:

- Current balance.
- Profit target progress.
- Daily drawdown.
- Overall drawdown.
- Trading days completed.
- Remaining requirements.
- Rule compliance.

## 12.4 Challenge Stages

The platform shall support configurable stages, including:

- Evaluation.
- Verification.
- Funded.
- Passed.
- Failed.

Different prop firms may have different evaluation rules.

The system must not assume that all firms use identical rules.

## 12.5 Funded Account Analysis

Users shall be able to analyze:

- Funded account performance.
- Drawdown.
- Profitability.
- Rule compliance.
- Historical challenge results.

---

# 13. REPORTS AND EXPORTS

**FR-012: Report Generation**

## 13.1 Report Types

The platform shall generate reports for:

- Individual account performance.
- Aggregated performance.
- Trade history.
- Strategy performance.
- Risk analysis.
- Psychology analysis.
- Trading sessions.
- Prop firm evaluation.

## 13.2 Export Formats

Supported formats:

- PDF.
- CSV.

## 13.3 Report Configuration

Users shall be able to select:

- Account.
- Date range.
- Report category.
- Applicable filters.

Exports must reflect the selected reporting criteria.

---

# 14. USER MANAGEMENT

**FR-013: Authentication and User Profiles**

## 14.1 Authentication

The platform shall support secure:

- User registration.
- Login.
- Logout.
- Password management.
- Account recovery.

## 14.2 User Profile

Users shall be able to manage:

- Display name.
- Email.
- Profile information.
- Preferences.
- Application settings.

## 14.3 Authorization

The platform shall enforce role-based access.

Users must only access their own private trading data.

Administrative permissions shall be separate from trader permissions.

---

# 15. INTELLIGENT TRADING ASSISTANT

**FR-014: Intelligent Trading Analysis**

## 15.1 Purpose

The platform shall be designed to support intelligent trading assistance as an advanced functionality.

## 15.2 Capabilities

The assistant should eventually help traders:

- Identify recurring trading mistakes.
- Analyze trading behavior.
- Identify strategy weaknesses.
- Recognize patterns in performance.
- Summarize trading activity.
- Generate personalized insights.
- Identify possible improvements in trading discipline.

## 15.3 Data Requirements

The assistant shall analyze available recorded information.

It must:

- Respect account separation.
- Respect selected date ranges.
- Identify missing information.
- Avoid fabricating statistics.
- Distinguish observations from recommendations.

The intelligent assistant is an analytical support feature, not a guarantee of profitable trading.

---

# 16. BUSINESS RULES

The following rules apply across the platform.

**BR-001:** A user may manage multiple trading accounts under one profile.

**BR-002:** Each trading account maintains independent account settings.

**BR-003:** Every trade must belong to one trading account.

**BR-004:** Strategies belong to the user profile and can be reused across accounts.

**BR-005:** Manual trade entry must not require entry price, exit price or lot size.

**BR-006:** Missing data must not be interpreted as zero.

**BR-007:** A positive net result represents a winning trade.

**BR-008:** A negative net result represents a losing trade.

**BR-009:** A zero net result represents a break-even trade.

**BR-010:** Only closed trades shall contribute to closed-trade performance statistics.

**BR-011:** Account-specific analytics must not include unrelated account records.

**BR-012:** Aggregated analytics must respect currency differences.

**BR-013:** Deleting a trade must update subsequent performance calculations.

**BR-014:** Deleting a strategy must not destroy historical trade records.

**BR-015:** Daily journals may exist without corresponding trades.

**BR-016:** Screenshots must remain associated with their respective records.

**BR-017:** Prop firm rules must be configurable.

**BR-018:** Imported trades must not be duplicated.

**BR-019:** Risk monitoring must distinguish platform calculations from actual broker-enforced restrictions.

**BR-020:** All user-owned records must be protected by authorization controls.

---

# 17. CALCULATION DEFINITIONS

All monetary calculations shall use the appropriate account currency.

## 17.1 Net Profit/Loss

Net P/L is the sum of recorded net trade results.

Net P/L = Sum of net P/L of closed trades.

For imported trades, fees must be accounted for consistently without double deduction.

## 17.2 Win Rate

Win Rate = (Winning Trades / Closed Trades) × 100

Break-even trades are excluded from the winning and losing trade counts.

## 17.3 Loss Rate

Loss Rate = (Losing Trades / Closed Trades) × 100

## 17.4 Profit Factor

Profit Factor = Gross Profit / Absolute Gross Loss

If gross loss is zero, the system shall display an appropriate unavailable or no-loss state rather than produce a division error.

## 17.5 Average Win

Average Win = Gross Profit / Number of Winning Trades

## 17.6 Average Loss

Average Loss = Absolute Gross Loss / Number of Losing Trades

## 17.7 Current Balance

Current Balance = Starting Balance + Net P/L

This calculation applies to the journal's recorded closed-trade results. Actual broker equity may differ due to open positions, deposits, withdrawals and other account activity.

## 17.8 Drawdown

Drawdown shall be calculated relative to a defined equity or balance high-water mark.

The platform must distinguish balance-based drawdown from equity-based drawdown.

## 17.9 Risk/Reward

Risk/reward calculations require sufficient information about initial risk and realized reward.

If the required data is unavailable, the metric shall not be fabricated.

## 17.10 Data Sufficiency

Every metric shall have defined minimum data requirements.

The platform must distinguish:

- Zero.
- Unavailable.
- Insufficient data.
- Not applicable.

---

# 18. NON-FUNCTIONAL REQUIREMENTS

## 18.1 Security

- Secure authentication.
- Password protection.
- Authorization controls.
- Secure communication.
- Protection against unauthorized data access.
- Secure handling of imported credentials and tokens.

## 18.2 Privacy

Users' trading information shall remain private.

One user must not access another user's records.

## 18.3 Performance

The application shall provide responsive navigation and efficient loading of dashboards, reports and trade histories.

Large datasets should support pagination and efficient querying.

## 18.4 Reliability

The system shall protect against accidental loss of saved records.

Database backup and recovery mechanisms shall be implemented.

## 18.5 Scalability

The architecture shall support increasing numbers of:

- Users.
- Trading accounts.
- Trade records.
- Screenshots.
- Reports.

## 18.6 Usability

The interface shall be:

- Simple.
- Consistent.
- Beginner-friendly.
- Responsive.
- Easy to navigate.

Trade entry should avoid unnecessary complexity.

## 18.7 Maintainability

The system shall use a modular architecture that supports independent development and maintenance of major features.

## 18.8 Compatibility

The web application shall support modern browsers.

The mobile application shall provide an interface adapted to mobile devices.

---

# 19. DATA ENTITY OVERVIEW

The following entities form the initial conceptual data model.

| Entity           | Purpose                             |
| ---------------- | ----------------------------------- |
| User             | Stores user information             |
| TradingAccount   | Stores account configuration        |
| Trade            | Stores individual trade records     |
| Strategy         | Stores user-created strategies      |
| TradeScreenshot  | Stores screenshot metadata          |
| TradePsychology  | Stores psychological information    |
| DailyJournal     | Stores daily reflections            |
| RiskSettings     | Stores account-specific risk limits |
| BrokerConnection | Stores integration information      |
| ImportRecord     | Tracks imported transactions        |
| PropFirmRules    | Stores evaluation rules             |
| Report           | Stores generated report metadata    |
| Notification     | Stores platform notifications       |

## 19.1 Main Relationships

- One User has multiple TradingAccounts.
- One User has multiple Strategies.
- One TradingAccount has multiple Trades.
- One TradingAccount has multiple DailyJournals.
- One TradingAccount has one configurable RiskSettings record.
- One Trade may have multiple TradeScreenshots.
- One Trade may have associated TradePsychology information.
- One Strategy may be associated with multiple Trades.
- One BrokerConnection may synchronize trading information into its associated account.

## 19.2 Data Ownership

All user-owned records must be associated with their owner.

Account-specific records must also reference the appropriate trading account.

---

# 20. DEVELOPMENT PRIORITIES

The product shall be developed incrementally.

## Level 1 — Core Foundation / MVP

- Authentication.
- User profiles.
- Multiple account management.
- Manual trade recording.
- Trade editing and deletion.
- Trade history.
- Strategy management.
- Basic dashboard.
- Basic performance analytics.
- Daily journaling.
- Screenshot management.

## Level 2 — Advanced Trading Analytics

- Advanced performance analytics.
- Risk management.
- Trading calendar.
- Psychology analytics.
- Strategy comparison.
- Account comparison.
- Prop firm management.
- Reports and exports.

## Level 3 — Intelligent and Automated Features

- Broker integrations.
- Automatic trade synchronization.
- Intelligent trading assistant.
- Advanced pattern recognition.
- Personalized trading insights.

The architecture should anticipate later levels without unnecessarily complicating the MVP.

---

# 21. ACCEPTANCE CRITERIA

The initial product shall be considered functionally ready for its MVP release when the following conditions are satisfied:

1. A user can register and authenticate.
2. A user can create multiple trading accounts.
3. Each account maintains independent settings.
4. A user can record a trade without entering entry price, exit price or lot size.
5. A user can edit and delete trades.
6. Trade results are classified correctly.
7. Trades remain associated with their respective accounts.
8. A user can create and manage personal strategies.
9. Strategies can be reused across accounts.
10. A user can attach multiple screenshots to trades.
11. A user can create daily journal entries.
12. Dashboard metrics update after trade modifications.
13. Individual and aggregated account views function correctly.
14. Account-specific data remains isolated.
15. Basic analytics produce correct results.
16. The interface works on desktop and mobile screen sizes.

Advanced requirements shall have separate acceptance tests before their respective releases.

---

# 22. CONCLUSION

The Forex Trading Journal shall be developed as a comprehensive trading management and analytical platform rather than a simple trade-recording application.

Its foundation shall consist of reliable account management, flexible trade recording, user-created strategies, structured journaling and accurate performance calculations.

Advanced analytics, risk management, prop firm tracking, broker integrations and intelligent assistance shall extend this foundation.

This specification establishes the functional scope and engineering direction for the project.

This document is not finished, meaning the functionality is not limitted to this document, due to time constraint we only included
what we can include on the time given, so take this in mind that our scope is not limmited to this documnet specification.

**End of Phase 2 — Software Requirements Specification.**
