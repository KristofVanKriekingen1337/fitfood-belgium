# FitFood Belgium — Master Development Specification

## 1. Assignment and role

Act as a senior full-stack software architect, software engineer, UX/UI designer, database architect, application security engineer and test automation engineer.

Your assignment is to design, implement, test and maintain a complete web application called **FitFood Belgium**.

FitFood Belgium is a free fitness, nutrition, workout tracking and personal coaching platform that combines functionality commonly found in applications such as MyFitnessPal, workout trackers and personal coaching platforms.

The application must allow users to track their nutrition, create meals, track daily habits, create training programs, log workouts, monitor physical progress and optionally work with one or multiple personal trainers.

The application must be:

- Secure.
- Maintainable.
- Modular.
- Extensible.
- Responsive.
- Accessible.
- Production-ready.
- Fully functional on desktop and mobile browsers.
- Suitable for hosting on GitHub Pages.
- Connected to Supabase for authentication, database functionality and backend operations.

The application is a website, not a native mobile application.

Do not attempt to implement the entire application in a single unstructured operation. Break development into manageable phases, maintain a backlog and validate each phase before proceeding.

---

# PART 1 — TECHNICAL FOUNDATION

## 2. Core development principles

Follow these principles throughout development:

- Security by design.
- Privacy by design.
- Separation of concerns.
- Modular architecture.
- Reusable components.
- Clean and maintainable code.
- Automated testing.
- Accessibility.
- Minimal infrastructure costs.
- Historical data integrity.
- Database-enforced authorization.
- Consistent user experience.
- No unnecessary dependencies.
- No unnecessary architectural complexity.
- No hardcoded secrets.
- No fabricated data presented as actual user data.
- No unfinished placeholder functionality presented as working functionality.

Prefer free and open-source technologies.

The application is intended for a relatively small community and should remain within free hosting and backend tiers wherever reasonably possible.

The application must not contain advertisements, subscriptions or paid functionality.

## 3. Technology stack

Use the following technology stack unless a documented technical limitation requires an alternative.

### Frontend

- React
- TypeScript with strict mode enabled
- Vite
- Tailwind CSS
- shadcn/ui
- Lucide icons
- React Router
- TanStack Query
- React Hook Form
- Zod
- Recharts
- i18next
- dnd-kit

### Backend

- Supabase
- PostgreSQL
- Supabase Authentication
- Supabase Row Level Security
- Supabase Edge Functions where privileged backend operations are required
- PostgreSQL database functions where appropriate

### Hosting

- GitHub Pages
- GitHub Actions for CI/CD

### Testing

- Vitest
- React Testing Library
- Playwright with TypeScript
- pgTAP or equivalent database testing
- axe-core
- ESLint
- Prettier

### Additional functionality

Use an appropriate free, open-source, browser-compatible barcode scanning library, such as ZXing.

Verify dependency compatibility and maintenance status before installation.

### Hosting restrictions

- Do not introduce a traditional backend server.
- Do not require Node.js to run in the production hosting environment.
- Compile the frontend into static files.
- Ensure all functionality works when hosted on GitHub Pages.
- Configure Vite base paths correctly.
- Configure routing appropriately for GitHub Pages.
- Support direct navigation and page refreshes.
- Configure authentication redirects correctly.
- Use hash-based routing if this provides the most reliable GitHub Pages implementation.
- Do not create a native Android or iOS application.
- Do not create a Progressive Web App.
- Do not implement offline synchronization.

## 4. Development and production environments

Maintain separate development and production environments.

### Development

- Local Vite development server.
- Local Supabase environment.
- Fictional test data.
- Automated testing environment.
- No production credentials.
- No production user data.

### Production

- GitHub Pages frontend.
- Hosted Supabase backend.
- Real user accounts.
- Production environment configuration.

Support an optional separately hosted development website if required later.

Never execute destructive tests against production.

Keep database changes in version-controlled SQL migration files.

Provide a concise README explaining essential setup and configuration. Do not generate unnecessarily extensive installation documentation.

## 5. Application architecture

Organize the application into functional domains:

- Authentication
- User management
- Profiles
- Coaching
- Nutrition
- Food database
- Meals
- Habit tracking
- Exercise database
- Training programs
- Workout execution
- Workout history
- Body measurements
- Reporting
- Personal records
- Goals
- Achievements
- Notifications
- Administration
- Audit logging
- Internationalization
- Shared UI components

Organize source code by functional domain.

Keep database access separate from presentation components.

Use reusable validation schemas and strongly typed domain models.

Generate TypeScript database types from the Supabase schema.

Avoid creating excessively large components or services.

---

# PART 2 — DESIGN AND USER EXPERIENCE

## 6. Visual identity

Application name: **FitFood Belgium**

Create a futuristic, gaming-inspired fitness interface.

The application should feel like a premium fitness command center, combining the visual identity of a modern gaming dashboard with the usability of a professional fitness platform.

The primary brand colors are:

- Neon lime green.
- Black.
- Dark charcoal.
- Purple accents.

The neon lime green must be bright and energetic, not emerald green, mint green or traditional fitness green.

### Mandatory color palette

| Purpose | Color |
|---|---|
| Primary neon lime green | #6DFF01 |
| Primary hover | #59D900 |
| Primary glow | #8AFF33 |
| Main background | #090909 |
| Secondary background | #1E1E1E |
| Card background | #151515 |
| Border color | #292929 |
| Purple accent | #A855F7 |
| Light purple | #C084FC |
| Dark purple surface | #1B1225 |
| Primary text | #F5F5F5 |
| Secondary text | #A3A3A3 |
| Error | #EF4444 |
| Warning | #F59E0B |
| Information | #60A5FA |

### Color usage

Use neon lime green for:

- Primary buttons.
- Active navigation.
- Selected elements.
- Progress indicators.
- Primary statistics.
- Completed workout sets.
- Completed habits.
- Positive status indicators.
- Primary chart series.
- Important interactive elements.

Use purple for:

- Achievements.
- Experience points.
- User levels.
- Trainer-related information.
- Secondary chart series.
- Secondary highlights.
- Special dashboard widgets.
- Personal records.

Use black text on neon lime green buttons.

Use predominantly black and dark charcoal backgrounds.

Do not use dark green as the main background color.

Define all colors centrally using CSS variables and design tokens.

Do not hardcode individual color values throughout components.

### Visual styling

Use:

- Modern typography.
- Geometric elements.
- Subtle neon glow effects.
- Dark cards.
- Clean spacing.
- Modern icons.
- Clear visual hierarchy.
- Subtle gradients.
- Animated progress indicators.
- Subtle achievement animations.
- High-contrast interactive elements.

Avoid:

- Excessive glow effects.
- Excessive gradients.
- Visual clutter.
- Distracting animations.
- Unreadable text.
- Generic corporate dashboard styling.

The design must remain professional and easy to use.

## 7. Responsive design

The website must support:

- Desktop browsers.
- Laptop browsers.
- Tablet browsers.
- Smartphone browsers.

Desktop is the primary design environment, but all functionality must remain usable on mobile browsers.

Provide:

- Collapsible desktop sidebar.
- Mobile navigation menu.
- Responsive cards.
- Responsive tables.
- Mobile-friendly workout logging.
- Touch-friendly buttons.
- Accessible form controls.
- Responsive reporting graphs.

Do not require horizontal scrolling for ordinary mobile workflows.

## 8. Accessibility and interaction

Target WCAG 2.2 AA accessibility.

Implement:

- Keyboard navigation.
- Visible focus indicators.
- Accessible labels.
- Accessible form validation.
- Appropriate contrast.
- Screen reader support.
- Accessible chart alternatives.
- Reduced-motion support.
- Loading indicators.
- Skeleton loaders.
- Meaningful empty states.
- Error states with recovery options.
- Toast notifications.
- Confirmation dialogs for destructive operations.

Do not rely exclusively on color to communicate information.

## 9. Internationalization

Support two languages:

- English.
- Dutch.

Default language: English.

Allow users to change their language through profile settings.

All application interface text must use translation keys.

Do not hardcode user-facing interface text inside components.

Support localized:

- Dates.
- Times.
- Numbers.
- Decimal separators.
- Validation messages.
- Notifications.
- Achievement descriptions.
- Measurement units.

Default timezone: Europe/Brussels.

Allow users to configure their preferred timezone.

Support metric and imperial measurement systems.

Store canonical measurements internally using metric units and convert them for display.

User-generated content does not require automatic translation.

Provide English and Dutch names for seeded foods where reliable translations are available.

---

# PART 3 — ACCOUNTS, ROLES AND COACHING

## 10. Authentication

Anyone can register an account, subject to applicable age and consent requirements.

Support:

- Email and password registration.
- Email verification.
- Login.
- Logout.
- Password reset.
- Session restoration.
- Google OAuth when configured.
- Discord OAuth when configured.

External authentication providers must be optional.

The application must remain fully functional without Google or Discord authentication.

Use Supabase Authentication.

Never store passwords in application database tables.

Never expose privileged Supabase credentials to the browser.

Only the public publishable or anonymous Supabase key may be included in the frontend.

Do not implement MFA during the initial release.

## 11. Roles

Implement three logical roles:

- Admin.
- Trainer.
- Trainee.

Roles must be additive rather than mutually exclusive.

Every registered account has access to personal fitness tracking functionality.

A trainer can simultaneously act as a trainee.

An administrator can also use personal fitness tracking functionality.

### Trainee

A trainee can:

- Manage their profile.
- Track daily food consumption.
- Create foods.
- Create meals.
- Manage daily habits.
- Create training programs.
- Browse and use the exercise catalog and existing personal exercises.
- Execute workouts.
- Log workout performance.
- Track body measurements.
- View personal reports.
- Manage personal goals.
- View achievements.
- Request trainer connections.
- Disconnect from trainers.
- Export personal data.
- Delete their account.

### Trainer

A trainer has all trainee permissions.

An approved trainer can additionally:

- Create a trainer profile.
- Accept or reject trainee requests.
- View connected trainees.
- View trainee nutrition.
- Comment on trainee food consumption.
- Modify trainee nutrition targets.
- Create meals for trainees.
- Assign daily habits.
- Create training programs.
- Assign training programs.
- Modify trainee training programs.
- Comment on completed workouts.
- Correct trainee workout data.
- View trainee workout history.
- View trainee measurements.
- Modify trainee measurements.
- View trainee reporting.
- Create goals for trainees.
- Manage private coaching notes.
- Manage global exercises.
- Disconnect from trainees.

A trainer must not access the private fitness data of users without an active accepted trainer relationship.

### Admin

An administrator can:

- Manage user accounts.
- Approve trainer applications.
- Reject trainer applications.
- Revoke trainer privileges.
- Suspend accounts.
- Ban accounts.
- Manage global foods.
- Manage global exercises.
- Manage default habits.
- Manage categories.
- Manage achievements.
- View platform usage statistics.
- Review content reports.
- Review audit logs.

Administrators must not have unrestricted routine access to private fitness data.

Implement a privileged support-access workflow requiring a legitimate reason, restricted scope, expiration and an audit record.

## 12. Trainer applications

Users cannot assign themselves the Trainer role.

Users can apply to become trainers.

A trainer application contains:

- Applicant identity.
- Biography.
- Specialties.
- Qualifications.
- Relevant experience.
- Motivation.
- Optional website URL.
- Application date.
- Application status.

Application statuses:

- Pending.
- Approved.
- Rejected.
- Revoked.

Only administrators can approve trainer applications.

The administration review list shows the applicant's current username with each application.

Trainer profiles may include specialties such as:

- Nutrition.
- Calisthenics.
- Powerlifting.
- Bodybuilding.
- HYROX.
- General fitness.
- Strength training.
- Mobility.
- Endurance.

Do not represent approved trainers as medically qualified or professionally verified unless an appropriate verification process has actually occurred.

## 13. Trainer relationships

A trainee can connect to multiple trainers simultaneously.

### Connection workflow

1. Trainee searches for a trainer.
2. Trainee opens the trainer profile.
3. Trainee sends a connection request.
4. Trainer receives an in-app notification.
5. Trainer accepts or rejects the request.
6. An accepted request creates an active coaching relationship.
7. Trainer receives authorized access to trainee fitness data.

Relationship statuses:

- Pending.
- Accepted.
- Rejected.
- Cancelled.
- Disconnected.

The trainee can cancel their outgoing request while it is pending and send a new request later.
Trainees see cancelled outgoing requests and trainers see cancelled incoming requests in the Archived tab. A cancellation notification opens that tab.

Either participant can disconnect.

Access must be revoked immediately after disconnection.

Previously created trainee-owned meals, goals and training programs remain available to the trainee.

All connected trainers can manage the trainee's shared fitness data.

Trainers can see shared comments written by other trainers.

Private coaching notes must only be accessible to their author while the relationship remains active.

Other trainers and the trainee must not be able to access private coaching notes through ordinary application functionality.

Handle legally required data-access requests through an appropriate privacy workflow.

Prevent duplicate active relationships.

Prevent self-connections.

Maintain a history of relationship status changes.

Record who performed each relationship change.

### Trainee coaching info and video feedback

Trainees can save optional allergies and intolerances and other coaching information from Coaching before connecting to a trainer. The fields are private until the trainee shares them with a named active trainer. Trainers see the current values in the trainee overview. The trainee can stop sharing independently for each trainer. Disconnection ends access, and a new connection requires a new share.

Coaching opens on My Coach with an active coach selector, timestamped two-way chat, unread indicators, assigned programs and optional coaching info. Find a Coach supports discovery and requests. Shared Videos lists dated YouTube threads, and Archived preserves connection history. Both participants can share YouTube links in chat or add dated videos with an optional title and comment. Trainers use My Trainees to converse and review videos. Play videos inline and keep an external YouTube link available. Explain at submission that anyone holding an Unlisted YouTube link can view and reshare it.

Both participants can reply while the relationship is active. A new video creates a notification for the other participant, and each reply creates a notification for the other participant. Each notification opens the exact conversation while access remains active. The trainee retains a read-only conversation after disconnecting and can remove their own video threads from FitFood. The stored conversation remains available to eligible participants if the video becomes unavailable. YouTube links and comment text stay out of public views and notification previews.

## 14. Trainer dashboard

Create a dedicated coaching dashboard containing:

- Active trainees.
- Pending connection requests.
- Searchable trainee list.
- Trainer profile settings.
- Reusable training programs.
- Reusable meals.

The trainee list should display:

- Username.
- Display name.
- Predefined avatar.
- Optional fitness goals.
- Relationship status.
- Last activity.

Do not display extensive reporting information for every trainee simultaneously.

Active trainers get a dedicated My Trainees navigation entry with their active trainees and a search by display name or username. Selecting a trainee opens their detail page. My Trainees also shows pending requests and archived relationships without fitness data. A trainer can review requests, and disconnecting archives the relationship. Reconnection requires fresh trainee consent.

Each active card uses initials, three configurable metrics, a period and an optional primary goal. Trainer-wide defaults are copied on acceptance. Trainers can apply a preset and override any metric. Display target percentages only for numeric goals. Deadline-only goals show status and deadline. Manage includes assigned programs, nutrition targets, goals, habits and private notes.

### Trainee detail page

Include:

- Overview.
- Nutrition diary.
- Nutrition targets.
- Nutrition reporting.
- Training programs.
- Workout history.
- Exercise reporting.
- Daily habits.
- Body measurements.
- Personal goals.
- Achievements.
- Shared comments.
- Private coaching notes.
- Allergies and notes the trainee has shared with this trainer.
- Video feedback conversations for this trainee and trainer.

Trainers must also have access to their own personal fitness dashboard.

The trainee's Progress page uses the same nutrition, training and measurement charts as their personal dashboard. Reports link to the trainee's diary and workouts. A connected trainer can log new body measurements from that page.

The trainer can switch between Trainee overview, Progress, Body measurements, Video feedback, and Private notes on the trainee detail page. Video notifications open the specific conversation in Video feedback. Private notes are visible only to their author during the active coaching relationship.

Clearly distinguish between editing personal data and editing trainee data.

Display a visible banner when a trainer is viewing or modifying a trainee's data.

Limit chat to active one-to-one coaching relationships. Exclude group announcements.

## 15. User profiles

User profiles contain:

- Username.
- Display name.
- Predefined avatar.
- Preferred language.
- Preferred timezone.
- Preferred measurement system.
- Minimum necessary age-verification information.
- Personal nutrition targets.
- Water target.
- Trainer relationships.
- Notification preferences.
- Dashboard preferences.
- Visibility preferences for optional navigation links.
- Shared appearance preference for Profile, Food Diary, Daily Habits and personal training screens.
- Gamification preferences.

Members can show or hide Food diary, Food database, Meals, Daily habits, Training programs, Workout history, Exercises, Progress, Goals, Achievements, and Coaching in the navigation menu. Preferences apply across devices and do not change access to those features or remove saved data.

Use predefined avatars instead of user-uploaded images.

Do not expose user email addresses publicly.

Avoid collecting unnecessary personal information.

---

# PART 4 — NUTRITION

## 16. Global food database

Create a searchable global food database.

All authenticated users can create foods.

New foods are immediately available to other authenticated users without requiring administrator approval.

Users can edit their own food definitions.

Administrators can edit all food definitions.

Other users can report incorrect food information.

### Food properties

Each food contains:

- Unique identifier.
- Food name.
- Optional Dutch name.
- Optional English name.
- Optional brand.
- Required category.
- Optional description.
- Grams or milliliters and a positive label reference amount, defaulting to 100.
- Calories per 100 units.
- Protein per 100 units.
- Carbohydrates per 100 units.
- Total fat per 100 units.
- Saturated fat per 100 units.
- Unsaturated fat per 100 units.
- Optional fiber, sugar and salt per 100 units in the food catalog.
- Optional barcodes.
- Optional purchase URLs.
- Optional serving definitions.
- Creator.
- Creation date.
- Last modification date.
- Archived status.

Do not require food pictures.

Do not integrate external food databases such as Open Food Facts during the initial release.

Use the same modal for creating and editing a food. Show a live label preview, keep additional nutrients collapsed initially and confirm before discarding changes. Existing meal and diary snapshots keep their original nutrients.

Do not track:
- Vitamins.
- Minerals.
- Other micronutrients.
- Separate monounsaturated and polyunsaturated fats.

### Nutritional validation

Prevent negative nutritional values.

Neither fat component can exceed known total fat. Allow up to 0.5 g for rounding their sum, both on the entered label and per 100 units.

Allow unknown nutritional values to remain unknown rather than incorrectly treating them as zero.

Do not automatically assume total fat minus saturated fat equals unsaturated fat.

Do not silently recalculate manufacturer-provided calories from macros.

### Food categories

Choose a predefined category from the shared bilingual catalog. The choices are Fruits, Vegetables, Meat, Fish and seafood, Dairy, Plant-based alternatives, Eggs, Bread and bakery, Grains and cereals, Pasta and rice, Legumes, Nuts and seeds, Snacks, Sweets and chocolate, Protein bars, Protein powders, Supplements, Drinks, Oils and fats, Sauces and condiments, Spreads, Ready meals, Frozen foods and Other.

### Purchase links

Purchase URLs are optional. Allow multiple purchase URLs per food.

Each purchase link may contain:

- Optional retailer name. Use the website hostname when only a URL is provided.
- Product URL.

Example retailers:

- Carrefour.
- Colruyt.
- Delhaize.
- Albert Heijn.
- Lidl.
- Aldi.
- Other retailers.

Do not scrape retailer websites automatically.

Do not require product prices.

Validate all external URLs.

## 17. Food servings

Allow multiple serving definitions per food.

Enter each size with separate fields for its name and its amount per item. Use grams for foods measured by weight and milliliters for foods measured by volume. Barcodes are optional.

Examples:

- One slice: 30g.
- One scoop: 25g.
- One package: 200g.
- One portion: 150g.
- One glass: 250ml.

Allow decimal quantities.

Users must be able to log food using:

- Grams.
- Milliliters.
- Defined servings.
- Fractional servings.

Calculate nutrition proportionally based on the consumed quantity.

Let users edit the portion count and total grams or milliliters independently. A saved size suggests a total based on the count. Nutrition uses the measured total entered by the user. Store the portion count and the measured amount together for food entries.

Example:

A food contains 20g protein per 100g.

The user consumes 150g.

The application records 30g protein.

Do not convert between grams and milliliters unless an appropriate conversion factor is available.

## 18. Food search and comparison

Support searching by:

- Food name.
- Alternative language name.
- Optional brand.
- Required category.
- Barcode.

Support sorting and filtering by:

- Calories per 100g.
- Protein per 100g.
- Carbohydrates per 100g.
- Total fat per 100g.
- Saturated fat per 100g.
- Unsaturated fat per 100g.
- Protein per 100 kcal.
- Carbohydrates per 100 kcal.
- Total fat per 100 kcal.
- Saturated fat per 100 kcal.
- Unsaturated fat per 100 kcal.
- Unsaturated-to-saturated fat ratio.

Compare up to four foods side by side per 100 g or per 100 ml, including fiber, sugar and salt. Exclude incompatible units. Show a dash for unknown values or undefined ratios. Expanding a food shows its reference amount and lets the user recalculate for a named serving.

Allow ascending and descending sorting.

Handle division by zero and missing nutritional values safely.

Clearly distinguish nutritional values per 100g from values per 100ml.

Allow users to favorite foods.

Display potential duplicates before creating a new food.

Do not silently merge foods.

Use pagination and debounced search.

## 19. Barcode scanning

Support browser-based barcode scanning using the device camera.

The website must support barcode scanning on compatible smartphone browsers without requiring a mobile application.

Use an appropriate free, open-source JavaScript barcode scanning library.

Workflow:

1. User selects Scan Barcode.
2. Browser requests camera permission.
3. User scans the barcode.
4. Application searches the internal food database.
5. If found, display the matching food.
6. If not found, allow the user to create a food with the scanned barcode.

Provide manual barcode entry as a fallback.

Stop the camera stream when scanning finishes or the user leaves the scanner.

Handle denied camera permissions gracefully.

Do not upload camera footage to Supabase.

## 20. Nutrition targets

Users can configure daily targets through their profile.

Supported targets:

- Calories.
- Protein.
- Carbohydrates.
- Total fat.
- Saturated fat.
- Unsaturated fat.
- Water consumption.

Targets are optional.

Connected trainers can modify these targets.

Do not automatically calculate or prescribe calorie targets.

Do not require different targets for training days and rest days.

### Historical target tracking

Maintain a complete history of target changes.

Each target change contains:

- Previous value.
- New value.
- Effective date.
- Modification timestamp.
- Modified by.
- Optional reason.

Example:

January 1:

- Calories: 2,500 kcal.
- Protein: 150g.

February 1:

- Calories: 2,300 kcal.
- Protein: 180g.

Historical reports must display the targets that were effective on the corresponding date.

Never apply current targets retroactively to historical reporting.

Notify users when their trainer modifies a target.

## 21. Daily food diary

Create a daily food diary.

Members can switch between Basic Theme and Fancy Theme in Profile. Basic Theme is the default and uses the existing layout. Fancy Theme shows calories and macro progress, entry shortcuts and daily targets in a dashboard layout. The selected theme follows the account across devices. Both themes use the same diary entries, targets, water log and day tags.

Users can navigate to any date, including historical and future dates.

Users can log:

- Individual foods.
- Reusable meals.
- One-time custom nutritional entries.
- Water consumption.

Each food diary entry contains:

- Consumption date.
- Consumption time.
- Food or meal reference.
- Quantity.
- Measurement unit.
- Nutritional snapshot.
- Optional notes.
- Created by.
- Last modified by.
- Planned or consumed status.

### Time-based ordering

Do not force users to categorize food into breakfast, lunch, dinner or snacks.

Instead, allow users to enter a consumption time using hours and minutes.

Display food entries chronologically.

Example:

07:30 — Oatmeal.

10:15 — Protein shake.

12:30 — Rice and tofu.

15:45 — Banana.

18:30 — Pasta.

Default the consumption time to the current local time.

Allow users to modify the timestamp.

Allow multiple entries with the same timestamp.

Historical entries can display their saved custom category.

### Daily overview

Display:

- Total calories.
- Total protein.
- Total carbohydrates.
- Total fat.
- Total saturated fat.
- Total unsaturated fat.
- Water consumption.
- Daily targets.
- Progress toward targets.
- Remaining amounts where applicable.
- Daily habit checklist.

Do not display judgmental warnings when users exceed nutritional targets.

### Food diary functionality

Members can optionally tag each diary date with Felt sick, Cheat day, Work event or Other. A date can have multiple tags, including dates with no entries yet. Tags are private to the diary owner and food logging, copying and nutrition totals work independently of them.

Allow users to:

- Add individual foods.
- Add multiple foods.
- Add meals.
- Edit entries.
- Delete entries.
- Copy individual entries.
- Copy an entire day.
- Copy entries to another date.
- Plan future consumption.
- Mark planned entries as consumed.
- Search favorite foods.
- Search recently consumed foods.
- Search frequently consumed foods.
- Create reusable meals from diary entries.

Planned food consumption must be visually distinguishable from actual consumption.

Planned entries must not contribute to actual consumption reports until marked consumed.

Only the diary owner can log, edit, copy or delete food entries. Connected trainers can view a trainee’s food diary.

Allow shared comments on individual food entries and entire days.

## 22. Historical nutrition integrity

Store nutritional snapshots when food or meal consumption is logged.

If a food definition changes later, previously logged consumption must retain its original nutritional values.

Example:

A food originally contains 20g protein per 100g.

A user consumes 100g on January 1.

On February 1, the food definition changes to 25g protein per 100g.

The January 1 entry must continue to contain 20g protein.

The same principle applies to:

- Calories.
- Carbohydrates.
- Total fats.
- Saturated fats.
- Unsaturated fats.
- Serving definitions.
- Meals.
- Meal ingredients.

If a user edits only the timestamp or notes of a historical entry, do not recalculate its nutritional snapshot.

If a user changes the consumed quantity, use the historical nutritional basis by default.

Only replace the historical nutritional basis when the user explicitly selects updated food information.

## 23. Meals

Users can create reusable meals consisting of multiple foods.

A meal contains:

- Name.
- Optional description.
- Ingredients.
- Ingredient quantities.
- Total number of portions.
- Calculated nutritional values.
- Owner.
- Visibility.
- Creation date.
- Modification date.

Automatically calculate:

- Total meal calories.
- Total protein.
- Total carbohydrates.
- Total fat.
- Saturated fat.
- Unsaturated fat.
- Nutritional values per portion.

Allow fractional portions.

Example:

A meal contains:

- 200g rice.
- 300g tofu.
- 150g vegetables.
- 20g olive oil.

The meal contains two portions.

The user can log:

- Half a portion.
- One portion.
- One and a half portions.
- Two portions.

### Meal visibility

Meals are private by default.

Connected trainers can access trainee meals.

Trainers can create meals for their trainees.

Users can explicitly share meals with the authenticated community.

Users can copy shared meals and modify their independent copies.

Shared meals must not expose private fitness or health information.

Changes to meal definitions must not modify historical food diary entries.

Do not implement:

- Preparation instructions.
- Shopping lists.
- Meal pictures.
- Automatic grocery ordering.

## 24. Water tracking

Implement water consumption separately from the daily habit checklist.

Support quick-add buttons:

- 250ml.
- 500ml.
- 750ml.
- 1L.

Allow custom amounts.

Allow editing and deleting water entries.

Display:

- Total daily consumption.
- Daily target.
- Remaining amount.
- Progress indicator.
- Historical consumption graph.

Store water entries individually with timestamps.

---

# PART 5 — DAILY HABITS

## 25. Daily checklist

Users can create their own personal daily checklist.

The checklist is automatically available for each day.

The Profile theme controls both Daily Habits and Food Diary. Basic Theme uses the standard checklist. Fancy Theme adds a completion summary for the selected date, streak cards and a suggested habits panel alongside the checklist.

Provide default habit suggestions, including:

- Creatine taken.
- Vitamins taken.
- Fruit eaten.
- Vegetables eaten.
- Drink 1L of water.
- Drink 2L of water.
- Stretching completed.
- Walk completed.

These are optional examples, not mandatory habits or supplement recommendations.

Users can create custom habits with arbitrary names.

Examples:

- Take 5g creatine.
- Eat two pieces of fruit.
- Drink 1L of water.
- Stretch for 10 minutes.
- Take vitamins.

Habits are checkbox-based.

Do not require numerical progress tracking.

Users can customize the habit name to include their preferred quantity.

### Habit functionality

Use the habit name as the only editable field when creating or editing a habit.

Allow users to:

- Create habits.
- Edit habits.
- Delete habits.
- Reorder habits.
- Check habits.
- Uncheck habits.
- View daily completion.
- View current streak.
- View longest streak.

Connected trainers can assign and modify habits.

Habits repeat every day.

Do not require specific weekdays, start dates or end dates.

### Habit deletion

Deleting a habit removes the habit and its associated completion history after explicit confirmation.

Do not generate unnecessary daily habit records for future dates.

Store date-based completion records efficiently.

Habit streaks must respect the user's timezone.

---

# PART 6 — TRAINING PLATFORM

## 26. Global exercise database

Create an extensive, searchable exercise database.

Both themes offer a searchable, paginated [Exercise Library](exercise-library.md) with favorites, grid and list views, English content and localized controls. Details show available ordered steps, approved static images, muscle labels, equipment, rest duration and tracking fields. Members can open the program builder with an exercise ready to add.

Seed the database with a curated and expandable exercise catalog.

Include exercises from:

- Calisthenics.
- Street workout.
- Gymnastics.
- Powerlifting.
- Bodybuilding.
- Olympic weightlifting.
- HYROX.
- CrossFit-style functional fitness.
- Strength training.
- Cardio.
- Running.
- Cycling.
- Mobility.
- Flexibility.
- Bodyweight training.
- Resistance band training.
- Kettlebell training.
- Dumbbell training.
- Machine-based training.
- Cable exercises.
- Ring exercises.

Include both common and advanced exercises.

### Example calisthenics exercises

- Push-up.
- Diamond push-up.
- Archer push-up.
- Pike push-up.
- Handstand push-up.
- Pull-up.
- Chin-up.
- Archer pull-up.
- Muscle-up.
- Ring muscle-up.
- Ring dip.
- Straight bar dip.
- Ring row.
- Front lever.
- Tuck front lever.
- Advanced tuck front lever.
- Straddle front lever.
- Back lever.
- Tuck planche.
- Advanced tuck planche.
- Straddle planche.
- Full planche.
- L-sit.
- V-sit.
- Dragon flag.
- Human flag.
- Handstand.
- Pistol squat.
- Nordic curl.

### Example powerlifting and strength exercises

- Barbell squat.
- Front squat.
- Bench press.
- Incline bench press.
- Deadlift.
- Sumo deadlift.
- Romanian deadlift.
- Overhead press.
- Barbell row.
- Dumbbell row.
- Leg press.
- Hack squat.
- Leg extension.
- Leg curl.
- Lat pulldown.
- Cable row.
- Cable fly.
- Biceps curl.
- Triceps extension.
- Lateral raise.

### Example HYROX exercises

- Running.
- SkiErg.
- Sled push.
- Sled pull.
- Burpee broad jump.
- Rowing.
- Farmer's carry.
- Sandbag lunges.
- Wall balls.

These examples are not exhaustive.

Do not claim that the exercise database contains every exercise in existence.

### Exercise properties

Each exercise contains these properties where available.

- One English name.
- Categories.
- Primary muscle groups.
- Secondary muscle groups.
- Required equipment.
- Instructions.
- Optional alternative exercises.
- Supported measurement fields.
- Default rest duration.
- Creator.
- Visibility.
- Archived status.

Exercises may belong to multiple categories.

Global search must find exercises independently of their categories.

Do not require difficulty levels.

Do not require exercise pictures or videos.

### Muscle groups

Support relevant muscle groups, including:

- Chest.
- Upper chest.
- Back.
- Lats.
- Trapezius.
- Shoulders.
- Front deltoids.
- Side deltoids.
- Rear deltoids.
- Biceps.
- Triceps.
- Forearms.
- Core.
- Abdominals.
- Obliques.
- Lower back.
- Glutes.
- Quadriceps.
- Hamstrings.
- Calves.
- Hip flexors.
- Adductors.
- Abductors.

### Equipment

Support equipment commonly found in gyms and calisthenics facilities.

Examples:

- Bodyweight.
- Barbell.
- Dumbbell.
- Kettlebell.
- Pull-up bar.
- Gymnastics rings.
- Parallel bars.
- Parallettes.
- Cable machine.
- Smith machine.
- Bench.
- Resistance band.
- Sled.
- Rowing machine.
- SkiErg.
- Treadmill.
- Exercise bike.
- Leg press.
- Other gym machines.

Administrators and approved trainers can manage global exercises.

## 27. Custom exercises

Only active trainers and administrators can create, edit, restore text and archive their own exercises and global catalog exercises. Members can browse, favorite and use exercises. Protect active program references when archiving.

Custom exercises must not automatically become available to the global community.

Connected trainers can access custom exercises belonging to their trainees.

Allow trainers and administrators to define:

- Exercise name.
- Category.
- Muscle groups.
- Equipment.
- Instructions.
- Supported measurement fields.
- Default rest duration.

Preserve historical workout records when custom exercises are modified or archived.

## 28. Exercise measurement system

Do not force every exercise to use repetitions and weight.

Implement configurable measurement fields.

Supported measurement types include:

- Sets.
- Repetitions.
- Weight.
- Added weight.
- Assistance weight.
- Bodyweight.
- Duration.
- Hold duration.
- Distance.
- Height.
- Resistance band.
- Left-side repetitions.
- Right-side repetitions.
- Left-side weight.
- Right-side weight.
- RPE.
- RIR.
- Rest duration.
- Tempo.

### Measurement examples

| Exercise | Measurements |
|---|---|
| Bench press | Sets, repetitions, weight |
| Pull-ups | Sets, repetitions |
| Weighted pull-ups | Sets, repetitions, added weight |
| Assisted pull-ups | Sets, repetitions, assistance weight |
| Tuck planche | Sets, hold duration |
| Running | Distance, duration |
| Sled push | Weight, distance, duration |
| Farmer's carry | Weight, distance, duration |
| Plank | Sets, duration |
| Box jumps | Repetitions, height |
| Cycling | Distance, duration |
| Wall balls | Repetitions, weight |
| Resistance band exercise | Repetitions, band |

Authorized exercise managers can choose tracking presets and individual fields. Programs can override tracking fields without modifying the catalog.

The workout interface must dynamically display the appropriate fields.

Reporting must respect measurement types.

Do not combine incompatible measurement units into meaningless totals.

Do not treat higher assistance weight as an improvement.

## 29. Training programs

The Profile appearance preference also controls Training Programs, the personal program builder and active personal workouts. In Fancy Theme, the program overview includes current program counts and recent completed workouts. The builder places the exercise catalog next to the template editor when space permits. Active workouts show exercise-by-exercise logging and a rest timer.

Use the following hierarchy:

Training program
→ Workout templates
→ Exercises
→ Prescribed sets
→ Measurement targets

Example:

Calisthenics Strength Program

Day 1 — Push:

- Pike push-ups.
- Ring dips.
- Tuck planche.
- Push-ups.

Day 2 — Pull:

- Pull-ups.
- Chin-ups.
- Ring rows.
- Front lever.

Day 3 — Legs:

- Pistol squats.
- Nordic curls.
- Calf raises.

Day 4 — Skill Training:

- Handstand.
- Muscle-up.
- Planche.

Users can create multiple active training programs simultaneously.

Programs are not tied to specific weekdays.

Users can freely name workout templates.

Program duration is optional and disabled by default.

### Training program functionality

Allow users to:

- Create programs.
- Edit programs.
- Duplicate programs.
- Archive programs.
- Delete programs with confirmation.
- Create workout templates.
- Duplicate workout templates.
- Add exercises.
- Remove exercises.
- Substitute exercises.
- Reorder exercises using drag and drop.
- Reorder workout templates.
- Configure individual prescribed sets.
- Configure rest durations.
- Add exercise notes.
- Add optional warm-up sections.
- Add optional cooldown sections.
- Create optional deload templates.

Do not implement:

- Training calendars.
- Mandatory weekday scheduling.
- Supersets.
- Circuits.
- Drop sets.
- AMRAP.
- EMOM.
- Full training program version history.

Historical completed workouts must remain independent of subsequent program modifications.

## 30. Trainer-created programs

Trainers can create reusable training program templates.

Trainers can assign the same program to multiple trainees.

Each trainee receives an independent copy.

Modifying one trainee's assigned program must not modify another trainee's program.

Trainees can modify programs assigned by their trainers.

When a trainee modifies a trainer-assigned program, notify the originating trainer if the relationship is still active.

Record:

- What changed.
- Who changed it.
- When it changed.

Trainers can modify assigned programs.

Trainees receive notifications when trainers modify their programs.

Trainer-created exercise instructions and trainee notes must be visually distinguishable.

## 31. Workout execution

Users can start a workout from:

- A workout template.
- A previously completed workout.
- An empty spontaneous workout.

When a workout starts, create an independent snapshot of the prescribed workout.

Never overwrite prescribed targets with actual performance.

### Prescribed versus actual performance

This is a critical business requirement.

Example:

The trainer prescribes:

| Set | Prescribed repetitions |
|---|---:|
| 1 | 12 |
| 2 | 12 |
| 3 | 12 |

When the trainee starts the workout, actual repetitions are prefilled with the prescribed values.

The trainee performs:

| Set | Prescribed | Actual |
|---|---:|---:|
| 1 | 12 | 8 |
| 2 | 12 | 10 |
| 3 | 12 | 7 |
| Extra set | None | 5 |

The application must preserve both prescribed and actual values.

The trainee performed 30 actual repetitions against 36 prescribed repetitions.

The original training program must still prescribe 36 repetitions.

Extra sets must not modify the original program.

### Set completion

Actual measurement fields should initially be prefilled with prescribed values.

However, prefilled values must not count toward reporting until the user explicitly completes the set.

Each set must support an appropriate status:

- Pending.
- Completed.
- Skipped.

Users can:

- Change actual repetitions.
- Change actual weights.
- Change actual duration.
- Change other applicable measurements.
- Exceed prescribed targets.
- Complete sets.
- Uncomplete sets.
- Skip sets.
- Add extra sets.
- Remove extra sets.
- Skip exercises.
- Substitute exercises.
- Add exercises.
- Add exercise notes.
- Add individual set notes.
- Record optional RPE.
- Record optional RIR.

Display previous exercise performance while logging a workout.

### Rest timer

Implement an optional rest timer.

Allow users to:

- Start the timer.
- Pause the timer.
- Reset the timer.
- Adjust the duration.

The timer must remain accurate when the browser tab is temporarily inactive.

Do not rely exclusively on counting JavaScript interval executions.

### Workout persistence

Save unfinished workouts automatically.

Allow unfinished workouts to be resumed.

Allow workouts to be completed with skipped or incomplete sets.

Allow users to backdate workouts.

Allow users to edit historical workouts.

Connected trainers can comment on and correct historical workout data, with auditing.

Track:

- Workout date.
- Start time.
- End time.
- Duration.
- Workout status.
- Prescribed exercise snapshot.
- Actual performance.
- Notes.
- Modification history.

Do not implement video uploads.

Do not calculate estimated one-repetition maximum or aggregate training tonnage during the initial release.

## 32. Workout history

Create a searchable workout history.

Display:

- Workout name.
- Date.
- Duration.
- Training program.
- Exercises performed.
- Completed sets.
- Skipped exercises.
- Personal records.
- Trainer comments.

Allow filtering by:

- Date range.
- Training program.
- Workout template.
- Exercise.

Allow users to open any historical workout and view individual set performance.

Allow editing or deleting historical workouts.

Deleting or modifying historical workouts must recalculate affected reports, personal records and achievements where applicable.

---

# PART 7 — REPORTING AND ANALYTICS

## 33. General reporting requirements

Reporting is a first-class feature of FitFood Belgium.

Create dedicated reporting pages rather than limiting reporting to small dashboard widgets.

Reports must be available to:

- The user.
- Their active connected trainers.

Support date filters:

- Today.
- Last 7 days.
- Last 30 days.
- Last 90 days.
- Current month.
- Current year.
- All time.
- Custom date range.

Support appropriate aggregation:

- Daily.
- Weekly.
- Monthly.
- Yearly.

Use Recharts for interactive charts.

Provide:

- Tooltips.
- Clear axis labels.
- Measurement units.
- Legends.
- Interactive filters.
- Accessible table alternatives.
- Empty states.

Do not display misleading graphs.

Do not fabricate data for users without historical records.

## 34. Nutrition reporting

Create a dedicated nutrition reporting dashboard.

Users can select which nutrients to display.

Supported metrics:

- Calories.
- Protein.
- Carbohydrates.
- Total fat.
- Saturated fat.
- Unsaturated fat.
- Water.

Example:

A user selects Carbohydrates and Last 30 Days.

The graph displays only carbohydrate consumption for that period.

Allow users to select multiple compatible nutrients.

Use separate axes or separate charts when measurement units differ.

Support:

- Line charts.
- Bar charts.
- Daily totals.
- Weekly totals.
- Monthly totals.
- Yearly totals.
- Daily averages.
- Weekly averages.
- Monthly averages.
- Historical target lines.
- Actual versus target comparisons.
- Macronutrient distribution.
- Frequently consumed foods.
- Foods contributing most to a selected nutrient.

Allow users to click a daily data point to open the corresponding food diary.

### Historical targets

Display the targets that were effective at the time of consumption.

Example:

January 1–15:

Protein target: 150g.

January 16–31:

Protein target: 180g.

The graph must display the target changing on January 16.

Do not use a single current target for the entire historical graph.

### Missing data

Missing food logs must be represented as missing data, not automatically as zero consumption.

Distinguish between:

- No data logged.
- Explicitly logged zero values.
- Partial nutritional information.
- Actual recorded consumption.

Exclude planned food entries from actual consumption reporting.

Clearly define how averages handle missing days.

## 35. Training reporting

Create an exercise-focused training reporting dashboard.

Users and connected trainers can search for any exercise and view its historical performance.

### Example: Pull-ups

A user selects Pull-ups and Current Month.

Display:

- Total repetitions performed this month.
- Total repetitions per day.
- Total repetitions per week.
- Highest repetitions in a single set.
- Average repetitions per completed set.
- Number of sessions.
- Prescribed versus actual repetitions.
- Historical progression graph.

Example historical data:

| Date | Total repetitions |
|---|---:|
| December 1 | 20 |
| December 4 | 25 |
| December 7 | 28 |
| December 10 | 32 |
| December 14 | 35 |

The user must be able to see whether their performance is progressing.

### Example: Bench press

Display:

- Maximum weight.
- Weight progression.
- Repetition progression.
- Performance per set.
- Number of sessions.
- Historical prescribed versus actual values.

### Example: Tuck planche

Display:

- Longest hold.
- Average hold duration.
- Total hold duration.
- Hold progression.
- Number of sessions.

### Example: Running

Display:

- Total distance.
- Total duration.
- Pace.
- Distance progression.
- Session frequency.

### Example: Assisted pull-ups

Display:

- Assistance weight progression.
- Repetition progression.
- Session frequency.

### General training metrics

Support:

- Total repetitions per day.
- Total repetitions per week.
- Total repetitions per month.
- Total repetitions per year.
- Highest repetitions in a single set.
- Maximum weight lifted.
- Longest hold duration.
- Exercise frequency.
- Workout frequency.
- Muscle group frequency.
- Prescribed versus actual performance.
- Historical performance tables.
- Personal records.
- Compatible exercise comparisons.

Only explicitly completed sets contribute to performance reporting.

Do not count skipped or incomplete sets.

Allow users to click graph data points to open corresponding workouts.

Recalculate affected reports when historical workouts are edited or deleted.

Do not label every increase in exercise quantity as an improvement without considering the measurement context.

## 36. Personal records

Automatically detect relevant personal records.

Examples:

- Highest repetitions in one set.
- Highest weight lifted.
- Longest hold.
- Longest distance.
- Fastest comparable performance.
- Lowest assistance weight under comparable conditions.

Create a dedicated personal records page.

Personal records must reference the original completed workout and set.

Display:

- Exercise.
- Record type.
- Record value.
- Previous record.
- Date achieved.

Notify users when a new personal record is achieved.

Recalculate personal records when historical data changes.

Do not create misleading records by comparing incompatible exercise variations or measurements.

---

# PART 8 — BODY MEASUREMENTS AND GOALS

## 37. Body measurements

Allow users to record body measurements daily.

Support:

- Body weight.
- Body fat percentage.
- Height.
- Neck circumference.
- Shoulder circumference.
- Chest circumference.
- Waist circumference.
- Hip circumference.
- Left upper arm.
- Right upper arm.
- Left forearm.
- Right forearm.
- Left thigh.
- Right thigh.
- Left calf.
- Right calf.

Allow custom measurement types.

All measurements are optional.

Users must be able to enter only their weight on a particular day without entering other measurements.

Allow multiple measurement entries per day.

Store measurement timestamps.

Allow users and connected trainers to enter and edit measurements.

Audit trainer modifications.

### Measurement reporting

Create historical measurement graphs.

Support:

- Date filters.
- Individual measurement selection.
- Compatible measurement comparisons.
- Historical trends.
- Personal measurement goals.

Allow comparison between body weight and calorie consumption using clearly separated measurement axes.

Do not implement progress picture uploads.

Do not provide medical diagnoses or automated body composition recommendations.

Do not calculate adult BMI interpretations for minors.

## 38. Personal goals

Allow multiple simultaneous personal goals.

Each new goal has a title, a description and a deadline. A reward or treat is optional. People can edit, archive, restore or delete their goals. Completing or failing an active goal immediately archives it with the chosen outcome. Restoring a goal clears its outcome and retains its reward. Earlier goals keep their saved information and can be edited in the same form.

Examples:

- Perform 15 consecutive pull-ups.
- Hold a tuck planche for 30 seconds.
- Bench press 100kg.
- Complete 50 workouts.
- Complete a personal habit streak.
- Reach a personal body-weight goal.

Connected trainers can assign goals.

Avoid competitive or gamified weight-loss goals.

---

# PART 9 — GAMIFICATION AND NOTIFICATIONS

## 39. Gamification

Create an optional personal gamification system.

Support:

- Experience points.
- User levels.
- Achievements.
- Unlockable profile titles.
- Personal streaks.
- Achievement progress.
- Achievement notifications.

Use purple as the primary visual color for gamification.

Create a futuristic achievement interface with locked and unlocked achievements.

### Trainee achievements

The opt-in collection has 88 personal badges across Workouts, Nutrition, Daily habits, Personal goals, Progress, Consistency, Miscellaneous and Secret. Both themes support category selection. Hide secret titles and requirements until earned. Trainer activity, coaching relationships and personal records do not earn badges. Each 100 XP adds a level.

Miscellaneous includes the Belgian milestones and **The Gym is no Joke** (75 XP). Record activity on April 1 of any year. Activity means a completed workout with a completed set, consumed diary entry, water, habit completion or body measurement. Use the assigned day, exclude future dates and planned entries, and award each badge only once. Calendar weeks start on Monday. Use historical best streaks, with corrections reflected at the next evaluation. Repeat goal milestones count distinct completion days. The two collector milestones exclude the collector series, and FitFood Legend requires all non-secret badges.

Administrators can manage achievements using supported rule types.

Do not allow administrators to execute arbitrary code through achievement definitions.

Prevent duplicate XP rewards.

Make achievement evaluation idempotent.

Do not reward calorie restriction, rapid weight loss, excessive exercise or repeated artificial data entry.

Do not implement public leaderboards.

Do not expose personal fitness achievements publicly by default.

Allow users to disable gamification entirely.

## 40. Notifications

Opening a notification as a trainer or trainee marks that notification read and refreshes the unread count. Fancy Theme groups notifications into Messages, Coaching, Requests and System. The card, including any visible participant name, opens the same destination as its action.

Include notifications for:

- Trainer applications.
- Trainer approval.
- Trainer rejection.
- New trainee requests.
- Accepted trainee requests.
- Rejected trainee requests.
- Trainer disconnections.
- Training program assignments.
- Training program modifications.
- Nutrition target modifications.
- Shared comments.
- Assigned goals.
- Personal records.
- Achievements.

Support:

- Unread notification count.
- Mark as read.
- Mark all as read.
- Delete notifications.
- Navigation to relevant application pages.

Do not implement:

- Direct messaging outside active coaching relationships.
- Group announcements.
- Browser push notifications.
- Notification emails beyond authentication-related emails.

Ensure notifications cannot expose information from a coaching relationship that is no longer authorized.

---

# PART 10 — DASHBOARD AND NAVIGATION

## 41. Main dashboard

Create a customizable personal dashboard.

The dashboard should provide an immediate overview of the user's fitness and nutrition activity.

Default widgets include:

- Daily calories.
- Protein progress.
- Carbohydrate progress.
- Total fat progress.
- Saturated fat progress.
- Unsaturated fat progress.
- Water consumption.
- Daily habit completion.
- Recent workouts.
- Training programs.
- Body weight trend.
- Personal goals.
- Recent personal records.
- Recent achievements.
- Current level.
- Experience points.

Allow users to:

- Enable widgets.
- Disable widgets.
- Reorder widgets.
- Reset dashboard layout.

Store dashboard preferences per user.

Dashboard statistics must be based on actual persisted data. Fancy Overview opens on today’s calories, protein, carbohydrates, fat, water and daily habits. The 7-day and 30-day views average recorded values for each metric against today’s targets and count days with a habit completion. Keep Log food in the welcome banner and View details on the habit card. Omit the separate Quick actions section in Fancy Theme.

Do not display fabricated statistics for new accounts.

Provide useful empty states with links to relevant functionality.

## 42. Navigation structure

### Overview

- Dashboard.

### Nutrition

- Food diary.
- Food database.
- Food comparison.
- Favorites.
- My meals.
- Shared meals.
- Daily habits.

### Training

- Training programs.
- Start workout.
- Workout history.
- Exercise database.
- Personal records.

### Progress

- Nutrition reporting.
- Training reporting.
- Body measurements.
- Measurement reporting.
- Goals.
- Achievements.

### Coaching

- Find trainers.
- My trainers.
- My trainees.
- Trainer applications.

Display trainer-specific navigation only when appropriate.

### Administration

- Users.
- Trainer applications.
- Food management.
- Exercise management.
- Default habits.
- Categories.
- Achievements.
- Content reports.
- Usage statistics.
- Audit logs.

### Account

- Profile.
- Settings.
- Notifications.
- Privacy.
- Export data.
- Delete account.
- Logout.

Implement global search across authorized foods, meals, exercises and training programs.

---

# PART 11 — DATABASE AND SECURITY

## 43. Database architecture

Design a normalized PostgreSQL database.

At minimum, consider the following entities.

### Accounts and authorization

- profiles
- user_roles
- user_preferences
- trainer_profiles
- trainer_applications
- trainer_relationships
- trainer_relationship_history
- trainer_private_notes
- account_status
- consent_records

### Nutrition

- food_categories
- foods
- food_barcodes
- food_servings
- food_purchase_links
- food_favorites
- food_reports
- nutrition_target_history
- meals
- meal_ingredients
- food_diary_entries
- food_diary_comments
- food_diary_day_comments
- custom_food_categories
- water_entries

### Habits

- habit_templates
- user_habits
- habit_completions

### Training

- exercises
- exercise_categories
- exercise_category_assignments
- muscle_groups
- exercise_muscle_groups
- equipment
- exercise_equipment
- exercise_measurement_types
- exercise_alternatives
- training_programs
- workout_templates
- workout_template_exercises
- prescribed_sets
- workout_sessions
- workout_session_exercises
- workout_session_sets
- workout_comments
- personal_records

### Progress

- measurement_types
- body_measurements
- goals
- achievement_definitions
- user_achievements
- xp_events

### Platform

- notifications
- dashboard_preferences
- audit_logs
- support_access_grants

Treat these names as an initial entity proposal.

Refine the schema where necessary to avoid unnecessary duplication or complexity.

### Database requirements

Use:

- UUID primary keys.
- Foreign keys.
- Appropriate unique constraints.
- Check constraints.
- Appropriate numeric precision.
- Creation timestamps.
- Modification timestamps.
- Ownership references.
- Indexes.
- Transactional operations.

Use UTC timestamps internally.

Represent user-local diary dates explicitly where necessary.

Use archival or deletion strategies appropriate to each entity.

Use appropriate cascade and restrict behavior.

Do not rely exclusively on frontend validation.

Use atomic database operations for workflows involving multiple related records.

## 44. Row Level Security

Enable Row Level Security on all exposed application tables.

Authorization must be enforced by PostgreSQL and Supabase, not merely by frontend route guards.

Implement policies for:

- Anonymous users.
- Authenticated users.
- Resource owners.
- Approved trainers.
- Active trainer relationships.
- Administrators.
- Privileged support access.

### Mandatory authorization scenarios

- A user can read their own food diary.
- An unrelated user cannot read that diary.
- An accepted trainer can read the diary. Only the owner can change food entries.
- A pending trainer cannot access the diary.
- A disconnected trainer immediately loses access.
- A suspended trainer loses coaching access.
- A trainer cannot access another trainer's private notes.
- A user cannot promote themselves to administrator.
- A user cannot approve their own trainer application.
- A user cannot bypass account suspension through direct API calls.
- A user cannot change resource ownership to gain unauthorized access.
- A user cannot read another user's private meals.
- A user cannot access another user's private exercises.
- Shared meals expose only intentionally shared fields.
- Users cannot forge audit records.
- Users cannot award themselves arbitrary XP.

Validate authorization for SELECT, INSERT, UPDATE and DELETE independently.

Protect database functions against privilege escalation.

Use restricted execution permissions and explicit search paths for privileged functions.

Never trust user-editable authentication metadata for authorization decisions.

Never expose service-role keys.

Do not expose private data through reporting views, RPC functions, joins or aggregate queries.

Avoid relying on stale role claims for operations requiring immediate access revocation.

Implement automated authorization tests using direct database and API access.

## 45. Audit logging

Record security-sensitive and coaching-related modifications.

Audit events should include:

- Actor.
- Action.
- Resource type.
- Resource identifier.
- Affected user.
- Timestamp.
- Changed fields.
- Optional reason.

Audit at minimum:

- Role changes.
- Trainer approvals.
- Trainer relationship changes.
- Account suspensions.
- Nutrition target changes.
- Trainer program modifications.
- Trainer workout corrections.
- Trainer measurement modifications.
- Administrative support access.

Protect audit logs against unauthorized modification.

Do not unnecessarily duplicate sensitive fitness information in audit records.

Users should be able to see relevant changes made to their own fitness data.

Private trainer notes must not be exposed through audit interfaces.

Generate security-sensitive audit records through trusted database or backend operations rather than trusting frontend-generated audit events.

## 46. Privacy and data protection

Implement privacy-conscious defaults.

Provide:

- Privacy policy page.
- Terms of service page.
- Consent management.
- Account data export.
- Account deletion.
- Trainer access revocation.
- Data retention controls.
- Administrative access auditing.

Support data exports in:

- JSON.
- CSV where appropriate.

Profile groups personal details in Profile, theme and menu visibility in Appearance, and data export, account activity and deletion in Data and privacy. A confirmation dialog explains that deleting the account permanently removes its personal tracking records. Deletion requires explicit confirmation and a recent sign-in.

Implement account deletion using a secure privileged backend operation.

Remove or appropriately anonymize personal data, subject to documented legal retention requirements.

Publicly contributed food definitions may be retained in anonymized form when appropriate.

Do not expose user email addresses publicly.

Do not expose personal nutrition, workout or measurement data publicly.

Treat fitness and body measurement information as potentially sensitive personal information.

Prepare the platform for GDPR compliance without claiming that technical implementation alone guarantees legal compliance.

### Minors

The application is intended to eventually allow minors to register.

Minor registration must be configurable.

Disable minor registration in production by default until applicable Belgian and European consent, privacy and safeguarding requirements have been verified.

Do not fabricate legal policies or claim legal compliance without appropriate review.

## 47. Application security

Follow OWASP security principles.

Address:

- Broken access control.
- IDOR and BOLA.
- Privilege escalation.
- Mass assignment.
- Cross-site scripting.
- SQL injection.
- Authentication abuse.
- Session handling.
- Open redirects.
- Unsafe external links.
- Insecure database functions.
- Information disclosure.
- Dependency vulnerabilities.
- Excessive data exposure.
- Resource exhaustion.

Validate all input.

Escape user-generated content.

Treat notes, comments, food descriptions and exercise instructions as plain text unless a safe formatting mechanism is explicitly implemented.

Validate purchase URLs and trainer website URLs.

Allow only appropriate HTTP and HTTPS external links.

Prevent unsafe URL schemes.

Use pagination and reasonable query limits.

Implement abuse controls where necessary.

Do not introduce unnecessary analytics or third-party tracking.

Document any security controls that GitHub Pages cannot enforce through configurable response headers.

Never silently weaken security controls to make tests pass.

---

# PART 12 — ADMINISTRATION

## 48. Administrator dashboard

Create a dedicated administrator dashboard.

### User management

Allow administrators to:

- Search users.
- View account status.
- Suspend accounts.
- Ban accounts.
- Reactivate accounts.
- Approve trainer applications.
- Reject trainer applications.
- Revoke trainer privileges.

Account suspension must be enforced at backend level.

### Food management

Allow administrators to:

- Search foods.
- Edit foods.
- Archive foods.
- Review reported foods.
- Manage food categories.
- Manage duplicate food reports.

Do not require approval of every newly created food.

### Exercise management

Allow active trainers and administrators to create, edit and archive global exercises.

Allow administrators to:

- Manage exercise categories.
- Manage muscle groups.
- Manage equipment.
- Manage exercise measurement types.

### Habit management

Allow administrators to:

- Create default habit suggestions.
- Edit default habit suggestions.
- Remove default habit suggestions.
- Manage default categories.

### Achievement management

Allow administrators to:

- Create achievements.
- Edit achievements.
- Disable achievements.
- Configure supported achievement rules.
- Configure XP rewards.

### Platform statistics

Display privacy-conscious aggregate statistics, such as:

- Total registered users.
- Active users.
- Approved trainers.
- Active coaching relationships.
- Number of foods.
- Number of meals.
- Number of exercises.
- Number of training programs.
- Number of completed workouts.

Do not expose unnecessary individual health information through platform statistics.

### Audit management

Allow authorized administrators to review audit events.

Provide filtering by:

- Date.
- Actor.
- Action.
- Resource type.
- Affected user.

---

# PART 13 — PERFORMANCE AND INFRASTRUCTURE

## 49. Free-tier optimization

Design for small-community usage.

Minimize:

- Unnecessary database requests.
- Repeated queries.
- Excessive real-time subscriptions.
- Unbounded result sets.
- Large frontend bundles.
- Duplicate data.
- Storage consumption.
- Edge Function invocations.

Use:

- Pagination.
- Indexed search.
- Query caching.
- Lazy loading.
- Code splitting.
- Efficient reporting queries.
- Batched operations.
- Debounced search.
- Appropriate database indexes.

Do not store user-uploaded pictures or videos.

Use predefined avatars and SVG icons.

Do not create scheduled jobs for functionality that can be efficiently calculated on demand.

Use server-side aggregation when large reporting datasets make client-side calculations inefficient.

Do not assume free-tier limits are unlimited.

Identify infrastructure limitations and any functionality that may require additional configuration or costs.

---

# PART 14 — SOFTWARE QUALITY AND TESTING

## 50. Automated testing

Automated testing is mandatory.

Every new feature and bug fix must include appropriate automated tests.

Do not consider a feature complete merely because the interface appears to work.

### Unit testing

Use Vitest.

Test:

- Nutrition calculations.
- Serving conversions.
- Meal calculations.
- Historical target selection.
- Food comparison calculations.
- Measurement conversions.
- Workout calculations.
- Completed set aggregation.
- Prescribed versus actual performance.
- Personal record detection.
- Habit streak calculations.
- Goal progression.
- Achievement evaluation.
- XP calculations.
- Date and timezone handling.
- Validation logic.
- Missing data handling.
- Division by zero.
- Decimal quantities.
- Historical snapshot behavior.

### Component testing

Use React Testing Library.

Test:

- Forms.
- Validation messages.
- Food diary interactions.
- Food search.
- Workout logging.
- Reporting filters.
- Habit checklists.
- Dashboard widgets.
- Role-specific interfaces.
- Notifications.
- Loading states.
- Error states.
- Empty states.

### Database and integration testing

Test:

- Database constraints.
- RLS policies.
- Ownership enforcement.
- Trainer relationship enforcement.
- Role assignment restrictions.
- Historical snapshot integrity.
- Account suspension.
- Account deletion.
- Audit logging.
- Transactional operations.
- Privileged database functions.

### End-to-end testing

Use Playwright with TypeScript.

Cover:

- Registration.
- Login.
- Password reset where testable.
- Food creation.
- Food diary logging.
- Food diary editing.
- Meal creation.
- Habit completion.
- Training program creation.
- Workout execution.
- Workout editing.
- Reporting.
- Trainer application.
- Trainer approval.
- Trainer connection.
- Trainer access.
- Trainer disconnection.
- Administrator operations.

Test all three logical roles.

Test desktop and mobile browser resolutions.

Use Chromium, Firefox and WebKit for appropriate critical user journeys.

### Security testing

Explicitly attempt unauthorized operations.

Examples:

- Access another user's diary by changing an identifier.
- Modify another user's private meal.
- Access trainee data before accepting a request.
- Access trainee data after disconnection.
- Promote a trainee to administrator.
- Approve a trainer application as a normal user.
- Read another trainer's private notes.
- Modify audit logs.
- Forge XP rewards.
- Bypass frontend restrictions through direct API calls.

Tests must verify that the backend rejects unauthorized operations.

### Accessibility testing

Use axe-core for automated accessibility checks on critical pages.

Include keyboard navigation tests where appropriate.

### Coverage

Target at least 80% meaningful unit test coverage for business logic.

Prioritize critical calculations and authorization over artificially increasing coverage.

Do not write meaningless tests solely to satisfy coverage requirements.

## 51. Mandatory regression scenarios

Implement automated regression tests for these critical business rules.

### Historical food data

Given a food has been logged in a diary, when its nutritional definition changes, then the historical diary entry retains its original nutritional values.

### Historical meals

Given a meal has been consumed, when its ingredients change, then historical consumption remains unchanged.

### Historical targets

Given a user changes their protein target, when historical reporting is displayed, then each day uses its effective historical target.

### Trainer access

Given a trainer has an accepted relationship with a trainee, when the trainee disconnects, then the trainer immediately loses access through both the UI and direct API calls.

### Multiple trainers

Given a trainee has two accepted trainers, when one trainer is disconnected, then the other trainer retains authorized access.

### Prescribed repetitions

Given a trainer prescribes 12 repetitions, when a trainee performs 8 repetitions, then the prescribed value remains 12 and the actual value is 8.

### Incomplete sets

Given a set is prefilled with 12 repetitions but is not completed, when reporting is calculated, then those repetitions are excluded.

### Extra sets

Given a trainee adds an extra set, when the workout is completed, then the extra set contributes to actual reporting without modifying the original training program.

### Program modifications

Given a trainer assigns the same program to multiple trainees, when one trainee modifies their program, then other trainees' programs remain unchanged.

### Personal records

Given a workout contains a personal record, when the workout is deleted, then the personal record is recalculated.

### Private notes

Given two trainers coach the same trainee, when one trainer attempts to access the other's private notes, then access is denied.

### Planned nutrition

Given a user plans future food consumption, when actual nutrition reporting is calculated, then planned consumption is excluded.

### Habit streaks

Given a user completes habits across consecutive local dates, when the streak is calculated, then the user's timezone is respected.

### Missing data

Given a user has not logged nutrition on a particular day, when a report is generated, then the day is represented as missing data rather than automatically as zero consumption.

---

# PART 15 — CI/CD AND REPOSITORY MANAGEMENT

## 52. GitHub Actions

Configure GitHub Actions.

For pull requests and development changes, execute:

- Dependency installation.
- TypeScript type checking.
- ESLint.
- Formatting checks.
- Unit tests.
- Component tests.
- Database tests where configured.
- Production build.
- Appropriate Playwright tests.
- Dependency vulnerability checks.

Deployment must be blocked when required checks fail.

Deploy the production frontend to GitHub Pages after successful validation of the main branch and appropriate deployment authorization.

Use GitHub environment configuration for deployment.

Never commit production secrets.

Keep local environment files out of version control.

Provide an example environment file containing placeholders only.

Use local Supabase for development and automated tests.

Use a separate hosted Supabase project for production.

Never execute destructive test operations against production data.

Do not automatically deploy destructive database migrations.

Require explicit review of production database changes.

## 53. Demo accounts and seed data

Provide exactly one persistent demo account for each logical role:

- Trainee.
- Trainer.
- Administrator.

The trainer account must also demonstrate personal fitness tracking functionality.

Seed realistic fictional data for:

- Foods.
- Serving definitions.
- Meals.
- Food diary entries.
- Habits.
- Nutrition target history.
- Exercises.
- Training programs.
- Workout sessions.
- Body measurements.
- Goals.
- Achievements.
- Trainer relationships.

Include sufficient historical data to demonstrate reporting functionality.

Demo accounts must only be created in local or explicitly designated test environments.

Never deploy publicly known administrator credentials to production.

Automated tests may create additional temporary accounts where necessary to verify authorization and multi-user scenarios.

## 54. Repository standards

Create and maintain an AGENTS.md file.

AGENTS.md must contain:

- Application purpose.
- Architecture overview.
- Technology stack.
- Coding conventions.
- Folder structure.
- Design system.
- Security requirements.
- Database standards.
- Testing requirements.
- Definition of done.
- Rules for implementing new features.
- Rules for modifying existing functionality.

Maintain:

- README.md
- BACKLOG.md
- ARCHITECTURE.md
- SECURITY.md
- Version-controlled database migrations.
- Automated test suites.
- Translation files.

Keep documentation concise and synchronized with the implementation.

Do not document functionality as complete when it has not been implemented.

## 55. Reusable Codex skills

Create reusable repository skills using the supported Codex skill structure.

Verify the supported skill directory and file format for the installed Codex environment.

Create the following skills.

### Feature implementation skill

Responsibilities:

- Review existing architecture.
- Identify affected domains.
- Define acceptance criteria.
- Implement functionality.
- Add translations.
- Add tests.
- Validate security.
- Update the backlog.

### Database change skill

Responsibilities:

- Review existing schema.
- Create migrations.
- Add constraints.
- Add indexes.
- Review RLS.
- Add database tests.
- Regenerate TypeScript types.

### Security review skill

Responsibilities:

- Review authorization.
- Review input validation.
- Review data exposure.
- Review privileged operations.
- Review dependencies.
- Add security regression tests.

### Test implementation skill

Responsibilities:

- Identify testable business rules.
- Select appropriate test levels.
- Cover positive scenarios.
- Cover negative scenarios.
- Cover edge cases.
- Avoid brittle tests.

### UI implementation skill

Responsibilities:

- Follow the neon lime green, black and purple design system.
- Reuse components.
- Implement responsive layouts.
- Add accessibility.
- Add translations.
- Handle loading, empty and error states.

### Reporting implementation skill

Responsibilities:

- Define metric semantics.
- Validate date ranges.
- Handle missing data.
- Respect historical snapshots.
- Validate measurement units.
- Test aggregation.
- Verify authorization.

Use these skills to maintain consistency as the application grows.

---

# PART 16 — IMPLEMENTATION STRATEGY

## 56. Definition of done

A feature is complete only when:

- Functional requirements are implemented.
- Acceptance criteria are satisfied.
- Appropriate automated tests exist.
- Tests pass.
- TypeScript compilation passes.
- Linting passes.
- Security requirements are satisfied.
- Database authorization is enforced.
- English translations exist.
- Dutch translations exist.
- Desktop layout works.
- Mobile browser layout works.
- Accessibility has been considered.
- Loading states exist.
- Empty states exist.
- Error states exist.
- No secrets are exposed.
- No unrelated functionality is broken.
- Relevant documentation is updated.
- Backlog status is updated.

## 57. Implementation phases

Implement the application in the following order.

### Phase 0 — Architecture and planning

- Inspect the repository.
- Identify existing code and constraints.
- Define architecture.
- Define database schema.
- Define entity relationships.
- Define permission matrix.
- Define initial acceptance criteria.
- Create implementation backlog.
- Create AGENTS.md.
- Create development skills.
- Establish testing strategy.

### Phase 1 — Application foundation

- Initialize React and TypeScript.
- Configure Vite.
- Configure Tailwind CSS.
- Implement the neon lime green, black and purple design system.
- Implement responsive navigation.
- Implement internationalization.
- Configure Supabase.
- Configure local development.
- Configure GitHub Actions.
- Configure testing infrastructure.

### Phase 2 — Authentication and authorization

- Registration.
- Login.
- Profiles.
- Role management.
- Trainer applications.
- Administrator approval.
- Account status.
- RLS policies.
- Authorization tests.

### Phase 3 — Food database

- Food creation and management.
- Food categories.
- Serving definitions.
- Favorites.
- Search.
- Nutritional filters.
- Food comparison.
- Purchase URLs.
- Barcode scanning.
- Duplicate detection.
- Content reporting.

### Phase 4 — Nutrition tracking

- Daily food diary.
- Nutrition calculations.
- Historical snapshots.
- Nutrition targets.
- Target history.
- Meals.
- Water tracking.
- Daily habits.

### Phase 5 — Training foundation

- Exercise database.
- Custom exercises.
- Equipment.
- Muscle groups.
- Measurement types.
- Training programs.
- Workout templates.
- Drag-and-drop ordering.

### Phase 6 — Workout execution

- Start workout.
- Prescribed snapshots.
- Actual performance.
- Set completion.
- Extra sets.
- Rest timer.
- Workout history.
- Spontaneous workouts.
- Historical workout editing.

### Phase 7 — Coaching

- Trainer discovery.
- Trainer relationships.
- Trainee detail pages.
- Trainer permissions.
- Trainer program assignments.
- Nutrition modifications.
- Shared comments.
- Private notes.
- Audit logging.

### Phase 8 — Reporting

- Nutrition reporting.
- Historical target reporting.
- Exercise reporting.
- Workout reporting.
- Body measurements.
- Measurement reporting.
- Personal records.

### Phase 9 — Engagement

- Personal goals.
- Achievements.
- XP.
- Levels.
- Notifications.
- Customizable dashboard.

### Phase 10 — Administration and privacy

- Administration dashboard.
- User management.
- Content management.
- Usage statistics.
- Support-access workflow.
- Consent management.
- Data export.
- Account deletion.
- Privacy controls.

### Phase 11 — Production readiness

- Complete security review.
- Complete accessibility review.
- Complete automated testing.
- Performance optimization.
- Browser compatibility validation.
- Responsive design validation.
- Deployment validation.
- Production configuration review.

## 58. Working instructions

Before implementing functionality:

1. Inspect the existing repository.
2. Do not overwrite unrelated existing code.
3. Identify technical blockers.
4. Create an architecture proposal.
5. Create a database entity relationship model.
6. Create a role and permission matrix.
7. Create the implementation backlog.
8. Define acceptance criteria.
9. Identify dependencies between features.
10. Begin with Phase 0.

During implementation:

- Work in manageable increments.
- Maintain the backlog.
- Run relevant tests after changes.
- Fix failures before proceeding.
- Preserve historical data integrity.
- Avoid unnecessary refactoring.
- Document important architectural decisions.
- Never silently weaken security controls.
- Never fabricate successful test results.
- Never claim deployment succeeded unless verified.
- Never deploy to production or execute destructive production operations without explicit authorization.
- Do not introduce paid services without explicit approval.
- Do not introduce features outside this specification without documenting the proposal.

When a requirement is ambiguous, prefer the simplest secure implementation consistent with this specification.

Record assumptions and decisions.

Only ask for clarification when a decision materially affects security, privacy, architecture or core business functionality.

Do not repeatedly ask for approval of minor implementation details.

## 59. Explicitly excluded functionality

Do not implement the following during the initial release:

- Native mobile applications.
- Progressive Web App functionality.
- Offline synchronization.
- External food database integration.
- Food pictures.
- Meal pictures.
- Exercise pictures.
- Exercise videos.
- Workout video uploads.
- Progress picture uploads.
- Direct messaging outside active coaching relationships.
- Group announcements.
- Push notifications.
- Public leaderboards.
- Paid subscriptions.
- Advertisements.
- Shopping lists.
- Training calendars.
- Mandatory weekday scheduling.
- Supersets.
- Circuits.
- Drop sets.
- AMRAP.
- EMOM.
- Estimated one-repetition maximum.
- Aggregate training tonnage.
- Full training program version history.
- Strava integration.
- Other external fitness platform integrations.
- Sleep tracking.
- Recovery questionnaires.
- MFA.
- Detailed micronutrient tracking.

Keep the architecture extensible so these features can be considered later without requiring a complete rewrite.

## 60. Final assignment

The objective is to progressively deliver a fully functional, secure, maintainable and visually impressive FitFood Belgium web application.

The application must provide an excellent experience for users who want to:

- Track what they eat.
- Compare nutritional values.
- Create reusable meals.
- Complete daily habits.
- Create training programs.
- Track actual workout performance.
- Analyze historical progress.
- Achieve personal fitness goals.
- Work with one or multiple trainers.

The visual identity must consistently use neon lime green (#6DFF01), black, dark charcoal and purple accents.

The most important architectural requirements are:

1. Database-enforced authorization.
2. Immediate trainer access revocation.
3. Historical nutrition integrity.
4. Historical workout integrity.
5. Separation of prescribed and actual workout performance.
6. Accurate reporting.
7. Automated regression testing.
8. Maintainability.
9. Free-tier infrastructure optimization.
10. Responsive website functionality.

Start by inspecting the repository and completing Phase 0.

Present the architecture, database design, permission matrix, backlog, technical risks and implementation plan before beginning Phase 1.
