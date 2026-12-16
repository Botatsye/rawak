# RAWAK (رَواق) — Master Product, UX, Ethics & System Requirements Specification

---

## 1. Executive Vision, Identity & Engineering Autonomy

### 1.1. Product Vision
Build **"رَواق" (Rawaq)** — a complete, production-ready, Arabic-first (RTL) microblogging and thoughtful discussion platform. Rawaq combines the conversational immediacy and fluidity of modern microblogging networks (such as X and Threads) with a serene, dignified editorial atmosphere and strictly enforced Islamic ethical guardrails.

The platform is designed for meaningful ideas, intellectual exchange, community discussions, and clean social interaction—completely free of visual clutter, algorithmic toxicity, indecent content, or harassment.

### 1.2. Full Engineering & Architectural Autonomy
This document defines **what** the system must do, **how it must behave** for every user role and edge case, and **what standards it must satisfy**.

You have **complete freedom** to make all technical implementation decisions, including:
- Project directory organization, module boundaries, and code architecture.
- Database schema design, indexing strategy, triggers, views, RPCs, and security policies.
- State management, caching, server/client boundaries, data-fetching patterns, and Realtime synchronization design.
- Validation libraries, utility helpers, and reusable UI abstractions.

**Non-Negotiable Completion Standard:**
- Zero placeholders, zero mock/hardcoded arrays, zero stubbed buttons, and zero `TODO` shortcuts.
- Every screen, modal, form, interaction, privacy rule, moderation check, and realtime subscription must function end-to-end against real Supabase services.

---

## 2. Technology Stack & Hosting Requirements

### 2.1. Core Platform Stack
- **Frontend & Application Framework:** Next.js with TypeScript and Tailwind CSS.
- **Backend, Auth, Database, Realtime & Media:** Supabase (PostgreSQL, Authentication, Realtime, Storage).
- **Database Provisioning:** Supply clean, complete, idempotent Supabase SQL setup/migration files alongside the codebase so the project owner can initialize or update the Supabase database reliably without manual table creation.
- **Environment Configuration:** Include a clear environment variable template documenting every required public/server key needed to connect to Supabase and run in production.

### 2.2. Strict Vercel Deployment Compliance
- The entire application must be engineered from day one for zero-friction deployment on **Vercel**.
- Generate **only** standard web project file types compatible with Vercel builds and serverless runtimes.
- **Zero Local Disk Persistence:** Vercel's serverless runtime is ephemeral and read-only. Never save uploaded files, logs, sessions, or local databases to the server filesystem. All persistent data and user media must live strictly in Supabase.
- **Remote Media Optimization:** Ensure external image domains from Supabase Storage render seamlessly in production without framework image-domain errors.
- **Production Build Gate:** Before concluding your work, verify that the production build completes cleanly with zero TypeScript errors, zero fatal lint errors, and zero runtime/routing warnings.

---

## 3. Visual Identity, Arabic Craft & Anti-AI Design System

### 3.1. Anti-AI Aesthetic Mandate
The interface must look like a bespoke, human-crafted Arabic editorial application—**not** a generic AI-generated template.
- **Strictly Banned Visual Patterns:**
  - Purple, indigo, violet, or pink-to-blue neon gradients.
  - Glowing background blobs, radial aurora blurs, or glassmorphic floating clutter.
  - Heavy stacked card boxes with deep drop shadows inside dark layouts.
  - Overly playful rounded pill overload, cartoonish illustrations, or decorative stock graphics.
- **Required Design Language — Editorial Dark Minimalism:**
  - **Deep True Charcoal Canvas:** A quiet, eye-friendly near-black primary background that makes long Arabic reading effortless without harsh pure-black OLED smearing.
  - **Hairline Structural Geometry:** Separate navigation rails, feed columns, posts, and modals using razor-sharp `1px` subtle borders rather than heavy boxed containers.
  - **Restrained Elevation:** Reserve slightly lighter charcoal surfaces strictly for interactive hover states, inputs, popovers, and modals.
  - **Dignified Color Accent:** Use a calm, authoritative **Emerald Green** accent for primary actions (publishing, following, active indicators, focus rings), paired with high-contrast off-white primary text, muted cool-gray secondary metadata, warm amber for warnings/limits, and crisp crimson strictly for destructive actions, errors, and active likes.
  - **Iconography Discipline:** Use a single cohesive, thin-stroke geometric icon family with uniform stroke weight across the entire product.

### 3.2. Arabic Typography & Bidirectional (BiDi) Precision
- **Native RTL Foundation:** The entire application must operate natively in Right-to-Left (`dir="rtl"`, `lang="ar"`) across layout grids, scrollbars, animations, modals, dropdown positioning, and chat alignment.
- **Arabic Readability:** Select a crisp, modern Arabic typeface suitable for UI and micro-editorial reading. Apply generous line height and comfortable font sizing for post bodies so Arabic letter connections and diacritics never clip or feel cramped.
- **Bidirectional Text Handling:** Mixed content is common in Arabic tech and cultural feeds. Ensure `@usernames`, URLs, English hashtags, email addresses, and technical terms render cleanly without reversing punctuation or breaking surrounding Arabic sentence flow. Display `@username` handles consistently with proper directional isolation so the `@` symbol never jumps to the wrong side.
- **100% Natural Arabic Microcopy:** Every single user-facing string—navigation items, button labels, form placeholders, helper text, error messages, empty states, confirmation dialogs, relative timestamps (e.g., "الآن"، "منذ دقيقتين"، "منذ 3 ساعات"، "أمس"، "14 مارس"), notification sentences, and browser page titles—must be written in refined, natural Modern Standard Arabic (العربية الفصحى المعاصرة). Zero leftover English labels.

### 3.3. Responsive Multi-Viewport Architecture
- **Wide Desktop Viewport:** A balanced, centered 3-column layout divided by vertical hairline borders:
  1. **Start Column (Right in RTL — Sticky Navigation):** Brand identity (**رَواق**), primary navigation links (`الرئيسية`, `استكشف`, `الإشعارات` with live unread count badge, `الرسائل` with live unread count badge, `المحفوظات`, `الملف الشخصي`, `الإعدادات`), a prominent primary compose button (`تدوينة جديدة`), and a compact signed-in user card with quick sign-out menu anchored at the bottom.
  2. **Center Column (Primary Stream):** Sticky translucent top bar showing the current page title/tabs or back navigation, followed by the main scrollable stream (Feed, Thread, Profile, Search, Notifications, Bookmarks, or Settings).
  3. **End Column (Left in RTL — Sticky Discovery Rail):** Instant search box, **"الوسوم النشطة"** (Trending Hashtags panel), **"أقلام يُنصح بمتابعتها"** (Suggested Accounts panel), and a subtle footer link opening **"ميثاق رَواق"** (the Platform Ethical Charter).
- **Medium/Tablet Viewport:** Collapse the right navigation column cleanly into an icon-only rail with tooltips; hide the left discovery column (all discovery features remain fully accessible via `/explore`).
- **Mobile Viewport:** Remove side rails; render a compact sticky top bar (Brand logo + user avatar shortcut), a fixed bottom 5-icon navigation bar (`الرئيسية`, `استكشف`, `الإشعارات`, `الرسائل`, `الملف الشخصي`) with live unread badges, and a thumb-reachable floating compose button on feed views.

### 3.4. Motion & Micro-Interaction Philosophy
- Motion must feel crisp, subtle, and instantaneous—never slow or distracting.
- Include restrained tactile feedback for likes, bookmarks, tab switching, modal entry/exit, and toast notifications.
- Use optimistic updates for fast social interactions (likes, reposts, bookmarks, follows, posting) with graceful automatic rollback and error toast if the server rejects the action.

---

## 4. Islamic Ethical Framework, Content Safety & Trust Architecture

Ethical integrity is a **first-class architectural pillar** of Rawaq, enforced at the server and database layers—never as superficial client-only checks.

### 4.1. Multi-Layer Automated Text Moderation
Every single piece of user-authored text—posts, replies, quote commentary, direct messages, full names, usernames, and bios—must pass through a server-side moderation engine before being stored.

- **Prohibited Categories:**
  1. Arabic and English profanity, vulgarity, and obscenities.
  2. Indecent, sexually explicit, or adult terminology.
  3. Gambling, betting, lottery, and prohibited financial scam promotions.
  4. Blasphemy, hate speech, and insults targeting religious sanctities.
  5. Links pointing to known adult, gambling, or malicious domains.
- **Arabic Anti-Bypass Normalization:** The moderation engine must normalize text prior to screening so users cannot evade filters via common Arabic tricks:
  - Stripping all Arabic diacritics (تشكيل) and hidden zero-width characters.
  - Stripping elongated tatweel/kashida characters (ـ).
  - Unifying visually/phonetically equivalent Arabic letter variants (e.g., Alef forms, Taa Marbuta/Haa, Alef Maksura/Yaa).
  - Collapsing exaggerated repeated characters (e.g., stretching a single letter 4+ times).
  - Catching spaced-out letters and common Arabic/English evasion patterns.
- **Rejection UX:** When a submission violates policy, reject it cleanly without saving, preserve the user's draft text so they can edit it, and return a polite, clear Arabic message explaining that the content conflicts with Rawaq's ethical charter.

### 4.2. Strict Media Upload & Visual Safety Controls
- **Permitted Formats Only:** Accept strictly static safe raster image formats (`JPEG`, `PNG`, `WebP`).
- **Strictly Blocked Formats:** Reject videos, animated GIFs, SVGs (to prevent script/XSS injection), PDFs, and arbitrary binary uploads—validated both on the client for instant feedback and on the server/storage layer.
- **Size & Quantity Caps:** Maximum **4 MB** per post image, maximum **4 images** per post, and maximum **2 MB** for profile avatars and cover banners.
- **Safe Storage Naming:** Never preserve raw user filenames; store uploads under user-scoped random identifiers inside Supabase Storage so users can only manage their own media paths.

### 4.3. Anti-Harassment, Consent & Privacy Controls
- **Direct Message Privacy Tiers:** Every account has a configurable DM privacy setting with three explicit states:
  1. **`من أتابعهم فقط` (Following Only — Mandatory Default):** Only accounts that the recipient actively follows may initiate a conversation or send messages to them.
  2. **`الجميع` (Everyone):** Any authenticated, non-blocked user may message them.
  3. **`مغلقة تماماً` (Closed):** Nobody can initiate new messages or send DMs to this user.
- **Text-Only Direct Messages by Default:** Direct messages must remain strictly text-based to eliminate unsolicited inappropriate image sharing.
- **Comprehensive Blocking System:**
  - Any user can block any other user from their profile or from any post's overflow menu.
  - Blocking immediately and mutually severs any follow relationships between the two users.
  - Blocked users cannot view each other's profiles normally (show a dignified blocked-state notice with an unblock option for the blocker), cannot send or receive DMs from each other, cannot reply to each other's posts, cannot trigger notifications for each other, and are completely filtered out of each other's feeds and search results.

### 4.4. Community Reporting & Automatic Content Hiding
- Every post and reply includes an overflow menu (`⋯`) containing **"إبلاغ عن محتوى مخالف"**.
- Selecting report opens a clean modal with structured categories:
  - محتوى غير لائق أو مخالف للضوابط الشرعية
  - إساءة لفظية أو تحرش أو قذف
  - ترويج لقمار أو احتيال أو محرمات
  - محتوى مزعج أو متكرر (سبام)
  - Optional brief notes field for context.
- **Duplicate Prevention:** A user may report a specific post only once (gracefully inform them if they already reported it).
- **Automated Threshold Enforcement:** When a post accumulates **3 reports from unique accounts**, the database must automatically flag it as hidden (`hidden` state).
- **Immediate Visibility Suppression:** Hidden posts are instantly excluded from Home feeds, Explore/Search results, Trending hashtag counts, and public profile views.

### 4.5. Ethical Charter Agreement
- Registration must require an explicit, mandatory acknowledgment checkbox agreeing to **"ميثاق رَواق الأخلاقي"** (committing to respectful discourse and abstaining from prohibited or harmful content).
- Provide a clean modal or dedicated readable view of **"ميثاق رَواق"** accessible from both the registration screen and the platform footer.

---

## 5. Exhaustive Functional Specifications (Every Module & Flow)

### 5.1. Authentication, Onboarding & Guest Experience
- **Registration (`/register`):**
  - Collects: Full Name (الاسم الكامل), unique Username (`@username` — alphanumeric + underscore, 3–24 chars, with clear real-time formatting/availability validation), Email, Password (minimum 8 characters with clear strength/visibility toggle), and mandatory Ethical Charter checkbox.
  - Automatically initializes the user's profile with safe defaults (`dm_privacy = following_only`) upon account creation.
- **Sign In (`/login`):**
  - Clean email and password authentication with clear Arabic error states (e.g., invalid credentials, unverified email if applicable) and link to registration.
- **Session Persistence & Route Protection:**
  - Maintain secure, cookie-based authenticated sessions seamlessly across Server Components, Server Actions, and Realtime clients.
  - Authenticated users visiting `/login` or `/register` are redirected to the Home feed.
  - Unauthenticated guests trying to access private routes (`/messages`, `/notifications`, `/bookmarks`, `/settings`) are redirected to `/login`.
- **Read-Only Guest Browsing:**
  - Guests can freely browse the public Home feed, Explore/Search, Trending Hashtags, individual Threads, and Public Profiles.
  - Clicking any interactive action (Like, Reply, Repost, Bookmark, Follow, Report, Compose) presents a clean prompt/modal inviting them to sign in or create an account.

### 5.2. Smart Home Feed (`/`)
- **Dual Sticky Tabs:**
  - **"لك" (For You):** An engagement-and-recency ranked stream of public top-level posts. Ranking balances freshness (time decay so older posts naturally yield to newer ones) with genuine conversation weight (replies weighted slightly higher than likes/reposts to reward thoughtful discussion over shallow clicks). Automatically excludes hidden posts and content from blocked users.
  - **"أتابعهم" (Following):** A strict reverse-chronological stream of posts and reposts exclusively from accounts the signed-in user follows. If the user follows no one yet, render a thoughtful empty state with quick follow suggestions.
- **Feed Freshness & Pagination:**
  - Support cursor-based pagination (infinite scroll or crisp "عرض المزيد" trigger) so scrolling deep never duplicates or skips items as new posts arrive.
  - Render structurally accurate loading skeletons matching real post geometry to eliminate layout shift.

### 5.3. Post Composer & Rich Media Creation
- **Dual Entry Points:** Available inline at the top of the Home feed (for signed-in users) and via a global Compose Modal triggered from the sidebar button or mobile FAB.
- **Composer Capabilities:**
  - Auto-growing Arabic textarea (`placeholder="شارك فكرة نافعة أو ابدأ نقاشاً..."`).
  - **500-character limit** with a live subtle counter: neutral under 420 chars, amber warning at 420–485 chars, crimson at 486–500, preventing submission when empty or over limit.
  - **Multi-Image Attachments:** Select up to 4 valid static images with instant local previews arranged in a clean grid, individual remove (`×`) buttons, and clear upload progress states.
  - **Keyboard Shortcut:** Pressing `Ctrl + Enter` (or `Cmd + Enter`) submits the post immediately.
  - **Moderation & Error Resilience:** If moderation rejects the text or upload fails, display the specific Arabic error while preserving all typed text and selected images so nothing is lost.

### 5.4. Post Card Anatomy & Interaction Matrix
Every post rendered across feeds, threads, profiles, bookmarks, and search shares a cohesive, ultra-clean editorial structure:
- **Repost Context Header:** When displaying a reposted item, show a subtle top line (`أعاد النشر [الاسم]`) with a link to the reposter's profile.
- **Author Row:** Circular avatar (or refined monogram initials circle in dark emerald/slate tones if no avatar is uploaded), bold Display Name, optional subtle verification badge, isolated LTR `@username`, middle dot separator, and relative Arabic timestamp (with full exact Arabic date/time visible on hover).
- **Rich Text Body:**
  - Automatically parses and links Arabic and English `#hashtags` (navigating to Explore filtered by that tag) and `@mentions` (navigating to the mentioned user's profile).
  - Preserves intentional line breaks cleanly while preventing excessive blank-line spam.
  - Strictly safe rendering with zero raw HTML injection risks.
- **Adaptive Media Gallery:**
  - 1 image: Clean full-width rounded frame respecting aspect ratio with reasonable max-height cap.
  - 2 images: Balanced side-by-side 2-column grid.
  - 3 images: Editorial asymmetric grid (one dominant image + two stacked) or clean 3-tile layout.
  - 4 images: Symmetrical 2×2 grid.
  - **Fullscreen Lightbox:** Clicking any image opens a sleek dark fullscreen viewer supporting left/right keyboard navigation, swipe/arrow buttons for multi-image posts, image counter (`1 / 4`), and `Esc`/backdrop click to close.
- **Interactive Action Bar:**
  - **رد (Reply):** Displays live reply count; opens quick reply modal or navigates into the thread composer.
  - **إعادة نشر (Repost):** Toggles repost state with instant optimistic counter update and distinct emerald active state.
  - **إعجاب (Like):** Toggles like state with instant optimistic counter update and crimson filled heart.
  - **حفظ (Bookmark):** Privately saves/unsaves the post with instant confirmation feedback.
  - **مشاركة (Share):** Copies the canonical permalink of the post to clipboard and triggers a concise Arabic toast (`تم نسخ رابط التدوينة`).
  - **Overflow Menu (`⋯`):**
    - For Post Author: **"حذف التدوينة"** (protected by a clean confirmation dialog).
    - For Other Users: **"إبلاغ عن محتوى مخالف"** (opens Report Modal) and **"حظر @username"** (with confirmation dialog).

### 5.5. Threaded Discussions (`/post/[id]`)
- **Ancestor Context Chain:** If the opened post is itself a reply, display its parent post(s) above it visually linked by a continuous vertical hairline thread connector so readers always have full conversational context.
- **Graceful Missing Ancestors:** If a parent post was deleted or auto-hidden due to reports, display a calm, muted placeholder box (`هذه التدوينة غير متاحة أو تم إخفاؤها`) without breaking the thread hierarchy.
- **Hero Post View:** Larger typography for the focused post, complete Arabic timestamp and date, clear breakdown of replies/reposts/likes counts, and full interactive action bar.
- **Inline Contextual Reply Composer:** Positioned directly beneath the hero post, displaying `رداً على @username`, supporting the same moderation, character limits, and optional image uploads as top-level posts.
- **Replies Stream:** Displays all non-hidden, non-blocked replies chronologically beneath the composer, allowing users to click into any reply to continue deeper conversation branches.

### 5.6. User Profiles (`/profile/[username]`)
- **Profile Header:**
  - Wide cover banner (with a refined minimalist dark geometric fallback if unset).
  - Overlapping circular avatar with clean canvas-color ring border.
  - Contextual Action Cluster:
    - **Own Profile:** **"تعديل الملف الشخصي"** button opening the Edit Profile modal.
    - **Other User's Profile:** **"متابعة" / "تتابعه"** toggle button (changes to muted **"إلغاء المتابعة"** on hover when active), **"رسالة"** icon button (enabled if allowed by the user's DM privacy rules, or showing a clear tooltip explaining privacy restriction), and overflow menu (`حظر المستخدم`, `نسخ رابط الحساب`).
  - Identity Metadata: Display name, `@username`, subtle **"يتابعك"** (Follows you) pill if they follow the viewer, rich-text Bio, join date (`انضم في شهر ... سنة ...`), and clickable **المتابَعون (Following)** and **المتابِعون (Followers)** counts that open a clean list modal of those users with inline follow buttons.
- **Profile Content Tabs:**
  - **التدوينات (Posts):** User's top-level posts and reposts.
  - **الردود (Replies):** User's replies alongside brief parent context.
  - **الوسائط (Media):** Clean visual grid/stream of posts containing uploaded images.
  - **الإعجابات (Likes):** Posts the user has liked.
- **Edit Profile Modal:** Allows updating Display Name, Bio (with 200-char limit + moderation check), uploading/replacing Avatar, and uploading/replacing Cover Banner with instant preview and strict size/type validation.

### 5.7. Realtime Direct Messaging (`/messages`)
- **Inbox Layout:**
  - Desktop: Split-pane RTL workspace — Conversations List on the start/right side, Active Chat Window on the end/left side.
  - Mobile: Clean list-to-chat navigation with a prominent back button to return to the inbox list.
- **Conversations List:**
  - Ordered strictly by most recent message activity.
  - Shows participant avatar, name, truncated last message preview, relative timestamp, and an emerald unread indicator dot for conversations with unread messages.
  - Includes a **"محادثة جديدة"** (New Conversation) button opening a live user search modal. Search results clearly respect block status and visually indicate when a user has restricted DMs.
- **Active Chat Window:**
  - Top bar showing recipient avatar, name, `@username` (links to their profile), and quick Block/Report safety menu.
  - Scrollable message history with clear visual separation between sent messages (aligned start/right in subtle deep emerald surface) and received messages (aligned end/left in subtle charcoal surface), grouped naturally with clean timestamps.
  - Smart auto-scroll: smoothly scrolls to new incoming messages when the user is at the bottom of the chat; if the user scrolled up to read history, avoids jarring jumps and shows a clickable **"رسائل جديدة"** jump pill.
  - Message composer enforcing the server-side ethical moderation engine before delivery.
- **Live Realtime Behavior:**
  - Incoming messages appear instantaneously in both the active chat window and the conversations list without any page reload.
  - Opening or viewing an active conversation automatically marks unread incoming messages as read and synchronizes the navigation bar's unread DM badge.
  - **Dynamic Privacy Enforcement:** If a recipient blocks the sender or closes DMs during an existing thread, the composer disables cleanly with a clear Arabic notice and blocks further server submissions.

### 5.8. Realtime Notifications Center (`/notifications`)
- **Tracked Events:**
  - **Like:** `أعجب [الاسم] بتدوينتك`
  - **Reply:** `ردّ [الاسم] على تدوينتك` (with short snippet of the reply)
  - **Repost:** `أعاد [الاسم] نشر تدوينتك`
  - **Follow:** `بدأ [الاسم] بمتابعتك`
  - **Mention:** `ذكرك [الاسم] في تدوينة`
- **Live Delivery & Badges:**
  - New notifications stream in via Supabase Realtime, updating the unread counter badge on the navigation bar immediately and inserting new items at the top of the notifications list when open.
- **Organization & Actions:**
  - Filter tabs: **"الكل"** (All) and **"الردود والإشارات"** (Replies & Mentions).
  - Unread items carry a subtle visual highlight and mark themselves read upon click/navigation.
  - Header button **"تحديد الكل كمقروء"** clears all unread states in a single action.
  - **Suppression Rules:** Never generate self-notifications (liking/replying to own post), and never deliver notifications from blocked accounts.

### 5.9. Explore, Advanced Search & Trending Engine (`/explore`)
- **Unified Search Experience:**
  - Prominent search input with debounced querying synchronized to URL parameters so search results are shareable and survive page reloads.
  - Supports seamless Arabic substring and keyword matching across both posts and user profiles.
- **Search Result Tabs:**
  - **التدوينات (Posts):** Matching non-hidden, non-blocked posts ranked by relevance and recency.
  - **الأشخاص (People):** Matching users by `@username` or `full_name` with bio snippet and inline Follow button.
  - **الوسوم (Hashtags):** Clicking any hashtag (from a post, sidebar, or Explore) displays a dedicated hashtag header showing tag activity and all matching posts.
- **Trending Hashtags Engine:**
  - Dynamically calculates the most active hashtags from recent non-hidden public posts (e.g., rolling 7-day window) and displays them in both `/explore` and the desktop discovery sidebar.
- **Suggested Accounts:**
  - Recommends active accounts that the current user does not yet follow and has not blocked, prioritized by recent activity/followers.

### 5.10. Bookmarks (`/bookmarks`) & Account Settings (`/settings`)
- **Bookmarks:** Strictly private chronological collection of posts saved by the signed-in user (excluding any posts later deleted or hidden by moderation), with instant unbookmark support.
- **Settings:** Organized into clear, scannable editorial sections:
  1. **خصوصية الرسائل الخاصة:** Radio/card selector for `من أتابعهم فقط (موصى به)`, `الجميع`, and `إغلاق الرسائل الخاصة تماماً` with immediate save confirmation.
  2. **الحسابات المحظورة:** List of all accounts the user has blocked, each with a one-click **"إلغاء الحظر"** action.
  3. **ميثاق رَواق الأخلاقي:** Direct access to read the platform's ethical principles.
  4. **الجلسة والحساب:** Clean sign-out control.

---

## 6. Data Security, Privacy & Integrity Guarantees

The system must enforce strict backend/database-level security—never trusting client input alone:
1. **Strict Row-Level Security (RLS):** Every single table must enforce database-level access rules:
   - Users can only edit or delete their own profiles, posts, likes, bookmarks, follows, and blocks.
   - Direct message conversations and messages are strictly unreadable and unwritable by anyone who is not a verified participant in that specific conversation.
   - Notifications, bookmarks, blocks, and submitted reports are strictly private to their respective owners/recipients.
   - Hidden posts cannot be queried publicly by other users.
2. **Storage Access Isolation:** Users may only upload to and delete from their own storage namespace; public read is allowed solely for authorized media assets.
3. **Counter & State Integrity:** Like counts, reply counts, repost counts, and unread badges must remain accurate and resilient against rapid double-clicks, duplicate likes/follows/reports, or concurrent edits.
4. **Input Sanitization & Abuse Prevention:** Validate every server payload strictly (lengths, types, formats, allowed enums, MIME types) and defend against XSS, SQL injection, and open-redirect vulnerabilities.

---

## 7. Edge Cases, Empty States & Error Resilience Matrix

Design thoughtfully for every non-happy path so the application feels polished and dependable:
- **Empty States:** Every list (Home Following tab with 0 follows, Empty Profile tabs, Empty Bookmarks, No Notifications, No Conversations, No Search Results, No Blocked Users) must render a calm, helpful Arabic empty state with a relevant next action where appropriate.
- **Deleted or Hidden Content Mid-Session:** If a user attempts to like, reply to, or bookmark a post that was just deleted or auto-hidden, fail gracefully with a clear Arabic toast instead of crashing.
- **Network Failures & Optimistic Rollback:** If a like, follow, repost, or message send fails due to connectivity loss, automatically revert the optimistic UI state and inform the user clearly.
- **Broken/Unavailable Images:** Avatars fall back gracefully to clean Arabic monogram badges; broken post images render a subtle, non-jarring fallback frame rather than broken browser icons.
- **Custom Error & 404 Pages:** Include refined Arabic `404` ("الصفحة غير موجودة") and unexpected-error fallback screens with a direct button to return to the Home feed.
- **Profile/Post Not Found:** Navigating to a non-existent `@username` or invalid `/post/[id]` renders a clean, branded Arabic not-found state inside the main layout shell.

---

## 8. Accessibility, Performance & Final Verification Criteria

### 8.1. Accessibility & Usability
- Full keyboard operability: `Esc` closes modals, menus, and the image lightbox; arrow keys navigate multi-image lightboxes; logical `Tab` navigation order aligned with RTL flow.
- Meaningful Arabic `aria-label` attributes on all icon-only buttons (Close, Like, Reply, Repost, Bookmark, Share, Menu, Attach Image, Send Message).
- Maintain clear visual contrast ratios across dark surfaces so muted timestamps and secondary labels remain effortlessly readable.

### 8.2. Performance Expectations
- Minimize unnecessary client-side JavaScript bundles; leverage Server Components where appropriate for initial page rendering and SEO/metadata.
- Avoid N+1 query cascades when loading feeds, profiles, notifications, and conversations.
- Ensure smooth scrolling and zero layout shift during image loading and pagination.

### 8.3. Final Handoff Checklist
Before presenting the completed project, verify all of the following:
1. All environment variables are documented cleanly in an example file.
2. Complete Supabase SQL setup/migration files are present, syntactically valid, and cover all tables, indexes, triggers, functions, RLS policies, Realtime publications, and Storage bucket policies.
3. All core flows (Register with charter, Login, Guest view, Compose + Images, Moderation rejection, Home For You & Following, Threads, Profile & Edit, Bookmarks, Report & 3-report Auto-Hide, Block, DM Privacy & Realtime Chat, Realtime Notifications, Explore/Search/Trending) are fully wired with zero stub code.
4. A full production build succeeds cleanly with zero TypeScript or Next.js build errors, confirming readiness for immediate Vercel deployment.

