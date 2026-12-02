/**
 * Single source of truth for project content.
 * Every claim here is taken from the project's source code or README.
 */
export interface Screen {
	src: string;
	/** Smaller and full-size copies for the browser to choose from. */
	srcset: string;
	caption: string;
	alt: string;
}

export interface Project {
	slug: string;
	name: string;
	featured?: boolean;
	tagline: string;
	timeline: string;
	repo: string;
	card: Screen;
	cardStack: string[];
	stack: string[];
	problem: string;
	solution: string;
	highlights: { title: string; text: string }[];
	flow: string[];
	structure: string;
	contribution: string;
	tradeoffs: string[];
	heroScreens: Screen[];
	screens: Screen[];
}

const shot = (path: string, caption: string, alt: string): Screen => ({
	src: `/images/projects/${path}.webp`,
	srcset: `/images/projects/${path}-420.webp 420w, /images/projects/${path}.webp 603w`,
	caption,
	alt,
});

export const projects: Project[] = [
	{
		slug: 'work-01',
		name: 'FraudLens',
		featured: true,
		tagline: 'Explains why a message, email, screenshot or link looks like a scam.',
		timeline: 'May – Jul 2026',
		repo: 'https://github.com/SameerMahato/FraudLens',
		card: shot('fraudlens/home', 'Home', 'FraudLens home screen with message, screenshot, email and website analysers'),
		cardStack: ['SwiftUI', 'MVVM', 'Firebase', 'Gemini API', 'Vision'],
		stack: [
			'Swift',
			'SwiftUI',
			'Swift Concurrency',
			'Firebase Auth',
			'Cloud Firestore',
			'Cloud Functions (TypeScript)',
			'Gemini API',
			'Vision',
			'Swift Testing',
		],
		problem:
			'Scam messages, phishing emails and fake payment screenshots rely on urgency. People need a moment to check what they received before they act on it.',
		solution:
			'FraudLens takes pasted text, an email, a screenshot or a URL and returns a risk score with warning signs, reasoning and next steps. It describes risk and never declares something definitely safe or definitely a scam.',
		highlights: [
			{
				title: 'MVVM with injected services',
				text: 'Observable view models depend on protocols for auth, analysis and OCR. One container builds the concrete services, so tests swap in mocks.',
			},
			{
				title: 'API key stays on the server',
				text: 'The app calls a Cloud Functions proxy with a Firebase ID token. The function verifies it, validates input and calls Gemini with a fixed JSON schema.',
			},
			{
				title: 'Per-user protection',
				text: 'The proxy rate-limits each user with a Firestore transaction, and security rules limit each account to its own profile document.',
			},
			{
				title: 'Editable on-device OCR',
				text: 'Vision extracts text from screenshots on the device. The user can correct it before anything is sent for analysis.',
			},
			{
				title: 'Real failure states',
				text: 'Network errors map to readable messages for offline, timeout and expired sessions. Results have skeleton loading and retry.',
			},
			{
				title: 'One result model, tested',
				text: 'All analysers decode the same Codable result, so the result UI is shared. Swift Testing covers view models and JSON decoding.',
			},
		],
		flow: ['SwiftUI views', 'Observable view models', 'Protocol services', 'Cloud Function proxy', 'Gemini API'],
		structure: `App/          composition root, session state
Views/        auth, home, analysis screens
ViewModels/   one per flow
Services/     authentication
AI/  OCR/     analysis and text recognition
Networking/   async API client, errors
Components/   shared UI
functions/    TypeScript proxy`,
		contribution:
			'Personal project: I built the SwiftUI app, the Firebase integration, the Cloud Functions proxy and the tests.',
		tradeoffs: [
			'Routing analysis through a proxy adds a backend to maintain, in exchange for no AI key in the app binary.',
			'The rate limiter is deliberately simple. App Check would be the next layer against abuse.',
		],
		heroScreens: [
			shot('fraudlens/screenshot-input', 'Screenshot input', 'Screenshot analyser showing editable text extracted from an image'),
			shot('fraudlens/message-high-risk', 'High-risk result', 'Message analysis showing a high risk score and warning signs'),
			shot('fraudlens/website-result', 'Website result', 'Website analysis showing a low risk score and summary'),
		],
		screens: [
			shot('fraudlens/sign-in', 'Sign in', 'FraudLens sign in screen'),
			shot('fraudlens/screenshot-result', 'Screenshot result', 'Screenshot analysis with extracted text and high risk score'),
			shot('fraudlens/email-result', 'Email result', 'Email analysis with extracted sender, subject and urgency'),
		],
	},
	{
		slug: 'work-02',
		name: 'HealthSync',
		tagline: 'A UIKit fitness companion for workouts, BMI and daily water intake.',
		timeline: 'Mar – Apr 2026',
		repo: 'https://github.com/SameerMahato/HealthSync',
		card: shot('healthsync/workouts', 'Workouts', 'HealthSync workout categories screen'),
		cardStack: ['UIKit', 'Auto Layout', 'MVC', 'Firebase Auth'],
		stack: ['Swift', 'UIKit', 'Programmatic Auto Layout', 'MVC', 'Firebase Auth', 'UserDefaults', 'Swift Package Manager'],
		problem: 'Basic fitness habits are easier to keep when workouts, BMI and water intake live in one simple app.',
		solution:
			'HealthSync puts a library of 30 exercises in six categories, a BMI calculator, a water tracker and an editable profile behind email sign-in.',
		highlights: [
			{
				title: 'UIKit in code',
				text: 'Screens and constraints are written programmatically with Auto Layout, including reusable text field styling.',
			},
			{
				title: 'Auth-aware routing',
				text: 'The scene delegate checks the Firebase session at launch and swaps the root between sign-in and home.',
			},
			{
				title: 'Per-account local data',
				text: 'UserDefaults keys are prefixed with the signed-in user ID, so accounts on one device keep separate data.',
			},
			{
				title: 'Input and daily state',
				text: 'Forms validate input with inline errors, and water intake tracks a 3 L goal that resets each day.',
			},
		],
		flow: ['View controllers', 'Models', 'AuthManager', 'Firebase Auth', 'UserDefaults'],
		structure: `App/          scene routing, auth wrapper
Models/       workout and exercise data
Controllers/  one per screen
Extensions/   text field styling
Resources/    assets, launch screen`,
		contribution: 'Personal project: I built the screens, navigation, authentication and local persistence.',
		tradeoffs: [
			'UserDefaults keeps the app simple, but data does not sync between devices.',
			'MVC suited this scope. Larger screens would benefit from moving logic out of view controllers.',
		],
		heroScreens: [
			shot('healthsync/sign-in', 'Sign in', 'HealthSync sign in screen'),
			shot('healthsync/workouts', 'Workouts', 'HealthSync workout categories screen'),
			shot('healthsync/water-tracker', 'Water tracker', 'Water tracker with daily goal and progress bar'),
		],
		screens: [shot('healthsync/bmi-calculator', 'BMI calculator', 'BMI calculator with height and weight inputs')],
	},
	{
		slug: 'work-03',
		name: 'ExpenseTracker',
		tagline: 'On-device budgeting with charts, recurring bills and reminders.',
		timeline: 'Jan – Feb 2026',
		repo: 'https://github.com/SameerMahato/ExpenseTracker',
		card: shot('expensetracker/spending-charts', 'Spending charts', 'Spending screen with category donut chart and six month trend'),
		cardStack: ['SwiftUI', 'SwiftData', 'Swift Charts'],
		stack: ['Swift', 'SwiftUI', 'SwiftData', 'Swift Charts', 'UserNotifications'],
		problem: 'Tracking daily spending should not require an account or sending financial data to a server.',
		solution:
			'ExpenseTracker stores everything on the device and shows where money goes by category, against monthly budgets and over the last six months.',
		highlights: [
			{
				title: 'SwiftData models',
				text: 'Expense and budget models drive the views through live queries, with no accounts or backend.',
			},
			{
				title: 'Recurring expenses',
				text: 'On launch, due weekly or monthly entries are generated, with a cap on backfill after long gaps.',
			},
			{
				title: 'Swift Charts insights',
				text: 'A category donut and a six-month bar trend, alongside budget progress and over-budget states.',
			},
			{
				title: 'Everyday usability',
				text: 'Search, filter, sort, inline editing, empty states, haptics and an optional daily local reminder.',
			},
		],
		flow: ['SwiftUI views', 'SwiftData queries', 'ModelContainer', 'On-device store'],
		structure: `ExpenseTrackerApp      model container setup
ContentView            list, search, filter, sort
AddExpenseView         add and edit
ChartsView             category and monthly charts
BudgetsView            monthly limits
RecurringExpenseManager
NotificationManager`,
		contribution: 'Personal project: I built the data models, screens, charts and notifications.',
		tradeoffs: [
			'Local-only storage protects privacy but has no backup or sync yet.',
			'Next: CSV export, iCloud sync, a widget and multiple currencies.',
		],
		heroScreens: [
			shot('expensetracker/home-expenses-list', 'Expenses', 'Expense list with monthly total and search'),
			shot('expensetracker/spending-charts', 'Spending charts', 'Spending screen with category donut chart and six month trend'),
			shot('expensetracker/add-expense', 'Add expense', 'Add expense form with category, date and repeat toggle'),
		],
		screens: [shot('expensetracker/settings-reminder', 'Daily reminder', 'Settings screen with daily reminder toggle')],
	},
];
