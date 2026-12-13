// The app's features, module by module, shown under the hero (AppFeatures). Each line is something the app does
// today; the colours match the hero's steps.
import {
  LineChart, Users, FileUp, PieChart, ScanSearch, Coins, TrendingUp,
  Target, ListChecks, CalendarRange, Layers, Scale, Banknote,
  ShieldCheck, Shield, LifeBuoy, Mail, ClipboardCheck, Bell, Receipt,
  Lock, HardDrive, KeyRound, EyeOff, Smartphone, Code2,
} from 'lucide-react'

export const MODULES = [
  { k: 'track', name: 'Track your money', short: 'Track', tag: 'Every asset, for every member', c: '#7c3aed', icon: LineChart, items: [
    [Users, 'Family net worth', 'Every member and every asset in one number, loans taken off.'],
    [FileUp, 'CAS import', 'Upload your CAMS statement; every SIP, switch and sale comes in.'],
    [PieChart, 'Mutual funds', 'XIRR, gains and SIPs, and how far each fund is below its high.'],
    [ScanSearch, 'Fund insights', 'Your real equity, debt and gold split, market caps, sectors and stocks.'],
    [Coins, 'Stocks, gold and more', 'Stocks, gold, silver, FDs, EPF, PPF and NPS. Market prices update by themselves.'],
    [TrendingUp, 'Performance vs index', "Your funds' own NAV against Nifty 50, Nifty 500, Midcap 150 and Smallcap 250, with rolling returns.", 'New'],
  ] },
  { k: 'plan', name: 'Plan your goals', short: 'Plan', tag: 'One shared pool for every goal', c: '#d97706', icon: Target, items: [
    [Target, 'Goals', 'On track or short, and one amount, once or a month, that covers all of them.'],
    [ListChecks, 'Money for goals', 'Tick what counts. EPF, PPF and NPS stay for retirement.'],
    [CalendarRange, 'Year by year', "Each goal's equity and debt split, safer as its date comes near."],
    [Layers, 'Retirement buckets', 'The next 2 years of spending kept safe, refilled from growth.'],
    [Scale, 'Rebalance', 'Back to your target split: change SIPs, add a lump sum, or sell and buy.'],
    [Banknote, 'Need money', 'What to take out today, in what order, and the tax it costs.'],
  ] },
  { k: 'protect', name: 'Protect your family', short: 'Protect', tag: 'So nobody is left in the dark', c: '#e11d48', icon: ShieldCheck, items: [
    [Shield, 'Insurance', 'Term and health cover for each member, with policy numbers and nominees.'],
    [LifeBuoy, 'In an emergency', 'Whom to call, where the papers are, and the steps to claim.', 'New'],
    [Mail, 'Family email', 'A regular summary for your family of where every rupee and policy is.'],
    [ClipboardCheck, 'Financial checkup', '7 quick questions: insurance, emergency fund, nominees and a Will.'],
    [Bell, 'Reminders', 'SIP dates, insurance renewals and goal updates, by email.'],
    [Receipt, 'Income & expenses', 'Your monthly money in and out, so the plans use real numbers.'],
  ] },
  { k: 'private', name: 'Private and free', short: 'Private', tag: 'Your data stays in your Drive', c: '#0d9488', icon: Lock, items: [
    [HardDrive, 'Your own Google Drive', 'Everything lives in a Google Sheet you own. There is no Capital Friends server.'],
    [KeyRound, 'No bank logins', 'You upload statements. The app never asks for a bank password.'],
    [EyeOff, 'Hide amounts', 'One switch hides amounts and personal numbers when someone can see your screen.'],
    [Smartphone, 'Phone and laptop', 'Works in any browser, and installs on your phone like an app.'],
    [Code2, 'Free and open source', 'Free for every family, and the code is open for anyone to check.'],
  ] },
]

// Each feature's guide (the static pages under /<slug>/), so a card says how it works in the app, step by step
export const FEATURE_GUIDE = {
  'Family net worth': '/family-net-worth-tracker/', 'CAS import': '/cams-cas-import/', 'Mutual funds': '/mutual-fund-portfolio-tracker/',
  'Fund insights': '/mutual-fund-overlap/', 'Stocks, gold and more': '/track-fd-ppf-epf-gold-property/', 'Performance vs index': '/mutual-fund-nav/',
  Goals: '/goal-based-investing/', 'Money for goals': '/goal-based-investing/#money', 'Year by year': '/goal-based-investing/#years',
  'Retirement buckets': '/retirement-bucket-strategy/', Rebalance: '/portfolio-rebalancing/', 'Need money': '/which-investment-to-sell-first/',
  Insurance: '/insurance-tracker/', 'In an emergency': '/insurance-tracker/#emergency', 'Family email': '/family-financial-blueprint-email/',
  'Financial checkup': '/financial-health-check/', Reminders: '/family-financial-blueprint-email/#reminders', 'Income & expenses': '/family-income-expense-tracker/',
  'Your own Google Drive': '/your-data-in-your-google-drive/', 'No bank logins': '/your-data-in-your-google-drive/', 'Hide amounts': '/your-data-in-your-google-drive/#masking',
  'Phone and laptop': '/your-data-in-your-google-drive/#phone', 'Free and open source': 'https://github.com/jagadeeshkmanne/capital-friends',
}
