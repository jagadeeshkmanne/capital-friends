/**
 * FUND HOLDINGS - monthly job: what every fund holds (stocks, bonds, cash...), its asset split, large / mid / small split
 * and India / abroad split, read from each fund house's SEBI monthly portfolio file.
 *
 * Separate from the daily NAV job and safe to add: this file only adds functions. It reads MF_Data (one read) to match each
 * scheme to the AMFI fund codes of its plans, and never writes to the master DB sheet: the master DB sheet is large (adding a tab
 * to it timed out), so these tabs live in their own Google Sheet, "Capital Friends - Fund Holdings", which setup creates in the
 * master DB's Drive folder (its id is in Script Properties as FH_BOOK_ID):
 *
 *   MF_Holdings_Sources  one row per fund house: Enabled, URL format, scheme codes, disclosure page, last month, status
 *   MF_Breakdown         one row per scheme (latest month): asset split, large / mid / small, India / abroad, fund codes
 *   MF_Holdings          every holding of every scheme (latest 2 months): name, ISIN, industry / rating, asset, weight, market cap,
 *                        and how much of a stock is hedged by short futures (an arbitrage position, not real equity). In the order
 *                        saved, not sorted: a scheme's rows for a month sit together, its newest month lowest
 *   MF_MarketCap         AMFI's large / mid / small list by ISIN, refreshed when AMFI posts a new half-year list
 *   MF_Holdings_Log      one line per file or problem
 *
 * How a file is found: the URL format is filled in for the month and each scheme code, e.g.
 *   https://amc.ppfas.com/downloads/portfolio-disclosure/{YYYY}/{CODE}_PPFAS_Monthly_Portfolio_Report_{Month}_{DD}_{YYYY}.xlsx
 *   Placeholders: {YYYY} {YY} {MM} {M} {Month} {MONTH} {month} {Mon} {MON} {mon} {DD} {D} (last day of the month)
 *   {Dth} (31st, 30th...) {Mon4} (Jan, Feb... but June and July in full) {FY} (financial year: 2026-2027) {CODE} (a scheme's code)
 *   {*} (any text: such a file can only be found through the page).
 *   Codes cell: "PPFCF=Parag Parikh Flexi Cap Fund; PPLF=Parag Parikh Liquid Fund" (the name after = is optional).
 * The disclosure page (one or more addresses separated by spaces, which may use the same placeholders; "POST:<url>?<form>"
 * sends the form as a POST, as some sites load their file list that way; "POST:<url>?{json}" sends JSON, spaces as %20;
 * "BASE:<prefix>" among the addresses means the page's own links are served under that prefix, as Franklin's are; "NEAR" means the
 * month is written beside the link rather than in it; "EOM" means {DD} is the month's last day only, which keeps a fortnightly
 * file of the same month out, as Bandhan's dated the 15th) is where links are
 * looked for: in its links and anywhere in its text (also JSON). It finds a new scheme's code, this month's links when the
 * format stops working, and every link when the format has {*}.
 * URL format "auto" (given to every fund house without a tested rule): the disclosure page's links that name the month and
 * look like a monthly portfolio file (not fortnightly, risk, factsheet...) are read; the Log tab shows what was found.
 * .xlsx is read directly; .xls goes through a temporary Google Sheet (as TrendlyneData.js does); a .zip of files works too.
 *
 * A fund house the job cannot fetch (its site hides the file list behind an encrypted call, say) can be filled in by hand in
 * any of three ways, all read only when that fund house's own fetch did not come back OK, so none can override a site that
 * works, and in each a link or file naming another month is skipped, so last month's can be left where it is.
 *   1. Drop a .csv or .txt in the "Fund Holdings Inbox" folder with a line per file: "<fund house>,<link>". One file covers
 *      every fund house at once, and it stays where it is, so next month you just replace it.
 *   2. Paste this month's addresses into that fund house's Notes cell, separated by anything.
 *   3. Drop the monthly workbook itself in the inbox folder, named so it carries the fund house and the month. A file there is read only
 * when that fund house's own fetch did not come back OK, so it can never override a fund house whose site works. The file's name
 * must contain the fund house's name (and may name the month); once read it moves to a "used <month>" subfolder.
 *
 * A run has six minutes (Apps Script stops it there). It starts no new fund house after three, stops reading a fund house
 * at its next file after three and a half, saves what it has and books a follow-up run a minute later, which carries on
 * where this one stopped without fetching again what is saved. New rows are added at the bottom of MF_Holdings and the rows
 * they replace are deleted afterwards, so a run stopped in the middle of saving loses nothing that was saved before.
 *
 * One-time: run fundHoldingsSetup() from the Apps Script editor (creates the holdings sheet with its tabs, adds the fund houses
 * from MF_Data and a daily trigger, then fetches the latest month; the log shows the sheet's link). fundHoldingsRunNow() fetches again.
 * The daily trigger fetches last month's files for every enabled fund house that doesn't have them yet (SEBI's deadline
 * is the 10th) and emails the script owner only when something needs a look.
 */
var FH_CFG = {
  tabs: { src: 'MF_Holdings_Sources', breakdown: 'MF_Breakdown', holdings: 'MF_Holdings', mcap: 'MF_MarketCap', log: 'MF_Holdings_Log',
    check: 'MF_Holdings_Check' },
  bookName: 'Capital Friends - Fund Holdings',   // the Google Sheet that holds the tabs above
  inboxName: 'Fund Holdings Inbox',   // a Drive folder beside it: a file dropped here is read when a fund house's own site fails
  mfSheet: 'MF_Data',          // in the master DB, read only: A = Fund Code, B = Fund Name, F = Fund House
  hour: 13,                    // daily trigger hour (IST)
  budgetMs: 3 * 60 * 1000,     // a run starts no new fund house after 3 minutes
  cutMs: 3.5 * 60 * 1000,      // and a fund house still being read after 3.5 minutes stops at its next file: what it has is
                               // saved and the next run reads the rest. Apps Script stops a run at 6 minutes and a run stopped
                               // that way saves nothing, so the rest of the time is kept for saving.
  rowsPerRun: 15000,           // a run also stops fetching once this many holdings rows wait to be saved (saving takes about
                               // 30 seconds for every 20,000 rows)
  keepMonths: 2,               // months of holdings kept per scheme (latest + previous, for "what changed")
  logKeep: 3000,               // log lines kept
  missingMailDay: 15,          // from this day, an enabled fund house still without last month's files is emailed (once a month)
  dailyMs: 45 * 60 * 1000,     // at most this much run time a day for automatic runs, spread over as many runs as that takes.
                               // The account has 90 minutes a day and the other daily jobs measure about 6 (ATH is the biggest at 4).
  autoMaxFiles: 60,            // "auto": at most this many files from one page
  mcapPage: 'https://www.amfiindia.com/otherdata/categorisation-of-stocks',
  mcapFallback: 'https://portal.amfiindia.com/spages/AverageMarketCapitalization30Jun2026.xlsx'
};

var FH_HEAD = {
  src: ['Fund House', 'Enabled', 'URL Format', 'Codes', 'Disclosure Page', 'Last Month', 'Status', 'Checked', 'Notes'],
  breakdown: ['Scheme ID', 'Scheme', 'Fund House', 'Fund Codes', 'Month', 'Equity India %', 'Equity Abroad %', 'Arbitrage %',
    'Debt %', 'Money Market %', 'Cash %', 'REIT/InvIT %', 'Gold %', 'Silver %', 'Fund Units %', 'Other %',
    'Large Cap %', 'Mid Cap %', 'Small Cap %', 'Cap Unknown %', 'India %', 'Abroad %', 'Stocks', 'Total %', 'Source', 'Updated'],
  holdings: ['Scheme ID', 'Month', 'Holding', 'ISIN', 'Industry / Rating', 'Asset', 'Weight %', 'Market Cap', 'Hedged %', 'Saved'],
  mcap: ['ISIN', 'Company', 'Market Cap', 'Rank', 'List'],
  log: ['Time', 'Month', 'Fund House', 'Scheme', 'Status', 'HTTP', 'URL', 'Detail'],
  check: ['Fund House', 'Rule', 'AMFI Schemes', 'Saved', 'Missing', 'Coverage %', 'Totals Off', 'No AMFI Codes',
    'Older Month', 'What to look at', 'Missing Schemes']
};

// Rules that work today (each one tested on a real file). A fund house in MF_Data whose name contains the key gets the rule,
// Enabled, when its Sources row has no URL format yet or "auto"; any other format is never changed (your edits win).
// page = where links are looked for (see the top of this file); without it the AMFI-listed page is used.
// replaces = a rule of ours that has since stopped working: a row still holding it is replaced, so a fix reaches a
//   sheet that was already set up. A format you edited yourself never matches one of these, so your edits still win.
var FH_SEED = [
  { key: 'PPFAS',
    format: 'https://amc.ppfas.com/downloads/portfolio-disclosure/{YYYY}/{CODE}_PPFAS_Monthly_Portfolio_Report_{Month}_{DD}_{YYYY}.xlsx',
    codes: 'PPFCF=Parag Parikh Flexi Cap Fund; PPLCF=Parag Parikh Large Cap Fund; PPTSF=Parag Parikh ELSS Tax Saver Fund; ' +
      'PPCHF=Parag Parikh Conservative Hybrid Fund; PPDAAF=Parag Parikh Dynamic Asset Allocation Fund; ' +
      'PPAF=Parag Parikh Arbitrage Fund; PPLF=Parag Parikh Liquid Fund' },
  { key: 'SBI',   // one workbook, a sheet per scheme
    format: 'https://www.sbimf.com/docs/default-source/scheme-portfolios/all-schemes-monthly-portfolio---as-on-{Dth}-{month}-{YYYY}.xlsx' },
  { key: 'Nippon',   // one .xls, a sheet per scheme
    format: 'https://mf.nipponindiaim.com/InvestorServices/FactsheetsDocuments/NIMF-MONTHLY-PORTFOLIO-{DD}-{Mon}-{YY}.xls',
    page: 'https://mf.nipponindiaim.com/investor-service/downloads/factsheet-portfolio-and-other-disclosures' },
  { key: 'LIC',   // two workbooks a month (debt, equity), a sheet per scheme; the list comes from a POST, as on its page
    format: 'https://www.licmf.com/assets/pdf/statuary_disclosure_new/{*}/LIC MF Monthly {*} Portfolio_{Mon}-{YY}.xlsx',
    page: 'POST:https://www.licmf.com/downloads/consolidated-portfolio-files?id=639&month={M}&year={YYYY}' },
  { key: 'Canara Robeco',   // a file per scheme, listed on 3 pages a month
    format: 'https://www.canararobeco.com/wp-content/uploads/{*}/{CODE}-{*}-{Month}-{YYYY}.xlsx',
    page: [1, 2, 3, 4].map(function (n) { return 'https://www.canararobeco.com/documents/statutory-disclosures/scheme-dashboard/scheme-monthly-portfolio/?filteryear={YYYY}&filtermonth={M}&pagination=' + n; }).join(' ') },
  { key: 'Taurus',   // a file per scheme
    format: 'https://taurusmutualfund.com/sites/default/files/downloads/Taurus_{CODE}_Monthly_Portfolio_Report_Performance_{Month}_{YYYY}.xlsx',
    codes: 'Flexi_Cap_Fund=Taurus Flexi Cap Fund; Large_Cap_Fund=Taurus Large Cap Fund; Mid_Cap_Fund=Taurus Mid Cap Fund; ' +
      'Elss_Tax_Saver_Fund=Taurus ELSS Tax Saver Fund; Ethical_Fund=Taurus Ethical Fund; Infrastructure_Fund=Taurus Infrastructure Fund; ' +
      'Banking_Fin_Serv_Fund=Taurus Banking & Financial Services Fund; Nifty50_Index_Fund=Taurus Nifty 50 Index Fund' },
  { key: 'Aditya Birla',   // one zip a month holding one .xls, a sheet per scheme; the file list is JSON behind the portfolio page
    format: 'https://mutualfund.adityabirlacapital.com/-/media/bsl/files/resources/monthly-portfolio/{YYYY}/{*}{DD}{MM}{YYYY}{*}.zip',
    replaces: /abcscprod\.azureedge\.net/,   // Microsoft decommissioned that CDN; their own list still names it
    page: 'https://mutualfund.adityabirlacapital.com/postlogin/CustomApi/Resources/FactsheetAccordionById?id=3ccab227-9de5-4494-b78d-2b4f7c0c054a' +
      '&ctype=%2Fsitecore%2Fcontent%2FRoot%2FBSL%2FLibrary%2FLists%2FFAQ%2FCustomer%20Types%2FIndividual&month=%20&year=0' +
      ' HOST:https://mutualfund.adityabirlacapital.com' },   // the list still names abcscprod.azureedge.net, which no longer resolves
  { key: 'Baroda BNP',   // one workbook for all schemes (an .xlsx named .xls); its link ends in a document number
    format: 'https://www.barodabnpparibasmf.in/assets/download_documents/BOBBNPMF_Monthly_Portfolio_{DD}-{MM}-{YYYY}_{*}.xls',
    page: 'https://www.barodabnpparibasmf.in/downloads/monthly-portfolio-scheme' },
  { key: 'Shriram',   // one .xls for all schemes, in a folder per financial year
    format: 'https://cdn.shriramamc.in/uploads/Statutory-disclosure/Monthly--Fortnightly--Weekly-Portfolio-of-Scheme(s)/Monthly-Portfolio-for-the-Financial-Year/{FY}/Monthly-Portfolio-Shriram-Mutual-Fund-{Month}-{YYYY}.xls' },
  { key: 'Tata',   // one workbook for all schemes; the file name changes a little each month, so it is found on the page
    format: 'https://www.tatamutualfund.com/system/files/{*}/Monthly Portfolio as {*}{Month} {YYYY}{*}.xlsx',
    page: 'https://www.tatamutualfund.com/schemes-related/portfolio' },
  { key: 'UTI',   // a zip a month; one sheet in it holds every scheme, one under another; the zip's link comes from a JSON list
    format: 'https://d3ce1o48hc5oli.cloudfront.net/s3fs-public/{*}/uti_mf_scheme_portfolios_{DD}.{MM}.{YYYY}{*}.zip',
    page: 'https://www.utimf.com/api/get-consolidate-portfolio-disclosure?year={YYYY}&month={Month}' },
  { key: 'quant',   // a file per scheme, dated the last working day; the month's list is a JSON POST, as on its page
    format: 'https://quantmutual.com/Admin/disclouser/quant_{*}_{DD}_{Mon}_{YYYY}.xlsx',
    page: "POST:https://quantmutual.com/statutorydisclosures.aspx/displaydisclouser2?{id:'{M}',cat:'MONTHLY%20PORTFOLIO%20-%20FUND%20-%20WISE',tab:'{YYYY}'}" },
  { key: 'Sundaram',   // two workbooks a month (equity, fixed income) with numbered names; found by their link text on the list
    format: 'auto',
    page: 'POST:https://www.sundarammutual.com/ajax/Modules_Disclosure_Monthly_Fortnightly_Adhoc_Portfolios,App_Web_yzmrzodh.ashx?_method=GetCategory&_session=no?Catid=Monthly' },
  { key: 'DSP',   // a zip a month (debt and equity workbooks, a sheet per scheme) in a folder with a random name
    format: 'https://www.dspim.com/media/pages/mandatory-disclosures/portfolio-disclosures/{*}/dsp-monthend-portfolio-as-on-{D}-{month}-{YYYY}.zip',
    page: 'https://www.dspim.com/mandatory-disclosures/portfolio-disclosures' },
  { key: 'ICICI',   // one zip a month, a workbook per scheme (about 150); each section's subtotal is on its heading row
    format: 'https://www.icicipruamc.com/blob/downloads/Files/Monthly Portfolio Disclosures/{YYYY}/{Mon4}/Monthly-Portfolio-Disclosure-{Month}-{YYYY}.zip' },
  { key: 'Franklin',   // one workbook, a sheet per scheme; each stock's short future is in its own "derivative exposure %" column
    format: 'https://www.franklintempletonindia.com/download/en-in/monthly-portfolio-dsclr/{*}/{*}Monthly-Portfolio-ISIN-{DD}-{Mon}-{YYYY}.xlsx',
    page: 'https://www.franklintempletonindia.com/api/literature/v1/responseLitJson?type=report BASE:https://www.franklintempletonindia.com/download' },
  { key: 'Kotak',   // one workbook, a sheet per scheme (about 120); the folder changes every month, so the list comes from its API
    format: 'https://vatseelabs-s3.kotakmf.com/FormsDownloads/Portfolios/{*}/ConsolidatedSEBIPortfolio{Month}{YYYY}.xlsx',
    page: 'https://www.kotakmf.com/api/kotakapi/forms/user/getsubheaderList/417?option=51&pagination=1&pageSize=60&pageNumber=1 ' +
      'BASE:https://vatseelabs-s3.kotakmf.com/FormsDownloads' },
  { key: 'HDFC',   // a file per scheme (about 110) listed on one page; a hedged stock's own short future is in an "Unhedged % to NAV" column
    format: 'https://files.hdfcfund.com/s3fs-public/{*}/Monthly {*} - {DD} {Month} {YYYY}.xlsx',
    page: 'https://www.hdfcfund.com/statutory-disclosure/portfolio/monthly-portfolio' },
  { key: 'HSBC',   // a file per scheme, all months on one page; the links carry no file extension (the file is read by its first bytes)
    format: 'https://www.assetmanagement.hsbc.co.in/{*}/media/files/attachments/india/mutual-funds/portfolios/document-{DD}{MM}{YYYY}/{*}-{DD}-{Mon}-{YYYY}',
    page: 'https://www.assetmanagement.hsbc.co.in/en/mutual-funds/investor-resources/information-library' },
  { key: 'Quantum',   // one workbook a month, a sheet per scheme; the file name is a guid, so the page picks the month
    format: 'https://www.quantumamc.com/FileCDN/FactSheet/{*}.xlsx',
    page: 'https://www.quantumamc.com/portfolio/combined/-1/1/{YYYY}/{M}' },
  { key: 'Invesco',   // a file per scheme; its API lists a year at a time, the month being the field name ("OctUrl")
    format: 'https://www.invescomutualfund.com/docs/default-source/completes-monthly-holding/{*}.xlsx',
    page: ['equity', 'fixed-income', 'fund-of-funds', 'exchange-traded-fund', 'hybrid', 'fixed-maturity-plans', 'index-funds'].map(function (c) {
      return 'https://www.invescomutualfund.com/api/CompleteMonthlyHoldings?year={YYYY}&classification=' + c;
    }).join(' ') + ' NEAR' },
  { key: 'Mirae',   // a file per scheme (about 100); the list comes from a JSON POST, the month is in each file's name
    format: 'https://www.miraeassetmf.co.in/docs/default-source/portfolios/{*}_{mon}{YYYY}.xlsx',
    page: 'POST:https://www.miraeassetmf.co.in/AjaxService/GetDownloadsData?{"request":{"modulename":"portfolio_tab1","pgno":1,"pgsize":300}}' },
  { key: 'Bank of India',   // one workbook a month, a sheet per scheme; the month is spelt in full some months and short in others
    format: 'https://www.boimf.in/docs/default-source/investorcorner/monthly-portfolio/monthly-portfolio---{DD}-{mon}-{YYYY}.xlsx',
    page: 'POST:https://www.boimf.in/AjaxService.asmx/GetDocuments?{"pagno":0,"category":null,"fromDate":null,"toDate":null,"LibraryName":"InvestorCorner","folderName":"MONTHLY%20PORTFOLIO","CategoryValue":"no"}' },
  { key: 'PGIM',   // a file per scheme, one POST for every month at once; the file names have spaces in them
    format: 'https://www.pgimindia.com/api/v1/brochure/about-us/image/{*} {Mon} {YYYY}.xlsx',
    page: 'POST:https://www.pgimindia.com/api/v1/brochure/published/disclosure?{"headerId":2,"sectionId":"SECTION_747960037","source":"W","branchCode":null}' },
  { key: 'Motilal Oswal',   // one workbook a month, a sheet per scheme; it is filed under the month after the one it covers
    format: 'https://www.motilaloswalmf.com/content/dam/motilal-mf/downloads/mf/month-end-portfolio/{*}/Scheme Portfolio Details {Month} {YYYY}.xlsx',
    page: 'https://www.motilaloswalmf.com/content/aem-cloud-dept-backend-motilal-oswal/api/search-documents.json?year=&category=month%20end%20portfolio&month=&type=mf' },
  { key: '360 ONE',   // one workbook a month, a sheet per scheme; the file name ends in a hash, so the page finds it
    format: 'https://x-docket.360.one/IN_MF_MONTHLY_PORTFOLIO_{Mon}{YYYY}{*}.xlsx',
    page: 'https://www.360.one/asset/mutual-funds/downloads/' },
  { key: 'Union',   // a file per scheme, every month on one page
    format: 'https://www.unionmf.com/docs/default-source/{*}/{month}-{YYYY}/monthly-portfolio-report-{*}-{DD}-{MM}-{YYYY}.xlsx',
    page: 'https://www.unionmf.com/about-us/downloads/monthly-portfolio' },
  { key: 'Groww',   // one workbook a month, a sheet per scheme; the file name has spaces and sometimes a comma before the year
    format: 'https://assets-netstorage.growwmf.in/compliance_docs/Statutory Disclosure/Portfolio/{*}/Monthly Portfolio- {Mon} {DD}{*}{YYYY}.xlsx',
    page: 'https://growwmf.in/statutory-disclosure/portfolio' },
  { key: 'WhiteOak',   // a file per scheme; its list is asked for the monthly ones only, so the fortnightly files are left out
    format: 'https://content.whiteoakamc.com/{*}_{Mon}_{YYYY}_{*}.xlsx',
    page: 'https://cms.whiteoakamc.com/api/scheme-portfolios?filters%5Bperiod%5D%5B%24eq%5D=Monthly&pagination%5BpageSize%5D=100&sort%5B0%5D=published_date:desc&populate=*' },
  { key: 'Bajaj',   // a file per scheme; the list comes from the site's own media search, asked for this month's files
    format: 'https://media.bajajamc.com/wp-content/uploads/{*}/{*}Monthly-Portfolio-as-on-{DD}-{Mon}-{YYYY}{*}.xlsx',
    page: 'https://www.bajajamc.com/wp-json/wp/v2/media?search=monthly-portfolio-as-on-{DD}-{mon}-{YYYY}&per_page=100' },
  { key: 'Choice',   // a file per scheme; the list gives a path with no site in front, which BASE puts back
    format: 'https://doc.choicemf.com/portfolio-reports/{*}Monthly_Portfolio_Report_{Month}_{YYYY}{*}.xlsx',
    page: 'POST:https://choicemf.com/api/monthly-portfolio-report/portfolio-website-list?{} BASE:https://doc.choicemf.com' },
  { key: 'Angel One',   // a file per scheme; one or two of them run the month and year together ("October2026")
    format: 'https://cms.angelonemf.com/amc-cms/wp-content/uploads/formidable/20/Monthly-Portfolio-{Month}{*}{YYYY}-{*}.xlsx',
    page: 'https://www.angelonemf.com/downloads' },
  { key: 'Wealth Company',   // a file per scheme; the file name holds no month at all, so it is read from the record beside it
    format: 'https://www.wealthcompanyamc.in/uploads/Monthly_Portfolio_{*}.xlsx',
    page: 'https://www.wealthcompanyamc.in/literature-forms/portfolio-documents/monthly/ NEAR:300' },
  { key: 'Old Bridge',   // a file per scheme; September is written "Sept", which the short month name allows for
    format: 'https://www.oldbridgemf.com/uploads/OBMF_{*}_Portfolio_{Mon}_{YY}_{*}.xlsx',
    page: 'https://www.oldbridgemf.com/statutory-disclosures.html' },
  { key: 'NJ',   // a file per scheme; the file name sits in the link's query string, not its path
    format: 'https://downloads.njmutualfund.com/viewfile.php?file=NJ-MF-Monthly-Portfolio-{*}-{Month}-{YYYY}-{*}.xlsx',
    page: 'https://downloads.njmutualfund.com/njmf_download.php?nme=127' },
  { key: 'Trust',   // one workbook a month, a sheet per scheme; its name is an upload stamp, so the month is read from the record's title
    format: 'https://trustmf.com/Content/{*}/Monthly Port_{*}.xlsx',
    page: 'POST:https://www.trustmf.com/api/api/Trust/GetData?{"systemQueryFileName":"disclosuresweb.xml","tagName":"GetDisclosureByType",' +
      '"searchField":"","searchValue":"","sortField":"uploaddate","sortDirection":"DESC","replaceField":"_slug_","replaceValue":"portfolio-monthly-disclosure"} NEAR:200' },
  { key: 'Capitalmind',   // a file per scheme; some months carry the day as well ("August_31_2026"), so {*} stands in for it
    format: 'https://capitalmindmf.com/uploads/{*}Monthly_Portfolio_Disclosure_{Month}_{*}{YYYY}_{*}.xlsx',
    page: 'https://capitalmindmf.com/statutory-disclosures.html' },
  { key: 'Zerodha',   // a file per scheme; the file names have spaces and the dash before them is not always spaced
    format: 'https://assets.zerodhafundhouse.com/statutory-reports/portfolio-disclosures/{*}Monthly Portfolio {Month} {YYYY}.xlsx',
    page: 'https://www.zerodhacasefunds.com/resources/disclosures/portfolio-disclosures' },
  { key: 'Unifi',   // a file per scheme; "MP-" is the monthly file and "FN-" the fortnightly one
    format: 'https://unifimf.com/wp-content/uploads/fund-sheets/MP-{*}-{DD}{MM}{YYYY}.xlsx',
    page: 'https://unifimf.com/statutorydocuments/' },
  { key: 'Samco',   // a file per scheme; the overnight fund is filed under a second name, so two formats are given
    format: 'https://media.samcomf.com/scomamc/amc_documents/IN_MF_MONTHLY_PORTFOLIO_{Month}_{YYYY}_{*}.xlsx' +
      ' | https://media.samcomf.com/scomamc/amc_documents/IN_MF_Portfolio_Monthly_Fortnightly_{*}_{DD}{MM}{YYYY}_{*}.xlsx',
    page: 'https://www.samcomf.com/StatutoryDisclosure' },
  { key: 'Helios',   // a file per scheme, every month on one page; "monthly" in the name keeps the fortnightly files out
    format: 'https://www.heliosmf.in/wp-content/uploads/{*}/{*}monthly-portfolio-as-on-{Dth}-{month}-{YYYY}.xlsx',
    page: 'https://www.heliosmf.in/portfolio-disclosure/' },
  { key: 'Bandhan',   // a file per scheme, posted one per news item; the feed takes no filter, so the recent pages are read in turn.
    format: 'https://storage.googleapis.com/nonprod-static-assets-121to59kaawfgfi7bol/{*}/{*}{DD}-{month}-{YYYY}.xlsx',
    page: (function () {   // EOM: the fortnightly files of the same month are dated the 15th, so only the month-end day counts
      var a = [];
      for (var i = 1; i <= 30; i++) a.push('https://cmsnew.bandhanmutual.com/wp-json/finance-api/v1/posts/monthly-portfolios?page=' + i);
      return a.join(' ') + ' EOM';
    })() }
];

// Each fund house's monthly portfolio page, as listed on AMFI's portfolio disclosure page. Key = words in the MF_Data name.
var FH_AMFI_PAGES = [
  ['360 ONE', 'https://www.360.one/asset/mutual-funds/downloads/'],
  ['Abakkus', 'https://www.abakkusmf.com/statutory-disclosures.html'],
  ['Aditya Birla', 'https://mutualfund.adityabirlacapital.com/forms-and-downloads/portfolio'],
  ['AlphaGrep', 'https://www.alphagrepmf.ai/disclosures'],
  ['Angel One', 'https://www.angelonemf.com/downloads'],
  ['Axis', 'https://www.axismf.com/statutory-disclosures'],
  ['Bajaj Finserv', 'https://www.bajajamc.com/downloads?statutory-disclosures='],
  ['Bandhan', 'https://bandhanmutual.com/downloads/disclosures'],
  ['Bank of India', 'https://www.boimf.in/investor-corner#t2'],
  ['Baroda BNP', 'https://www.barodabnpparibasmf.in/downloads/monthly-portfolio-scheme'],
  ['Canara Robeco', 'https://www.canararobeco.com/documents/statutory-disclosures/scheme-dashboard/scheme-monthly-portfolio/'],
  ['Capitalmind', 'https://capitalmindmf.com/statutory-disclosures.html'],
  ['Carnelian', 'https://carnelianmf.com/statutory-disclosures'],
  ['Choice', 'https://choicemf.com/disclosures/monthly-portfolio'],
  ['DSP', 'https://www.dspim.com/about-us/mandatory-disclosure/portfolio-disclosures'],
  ['Edelweiss', 'https://www.edelweissmf.com/statutory#Portfolio-of-Schemes'],
  ['Franklin', 'https://www.franklintempletonindia.com/investor/reports?firstFilter-12'],
  ['Groww', 'https://growwmf.in/statutory-disclosure/portfolio'],
  ['HDFC', 'https://www.hdfcfund.com/statutory-disclosure/portfolio/monthly-portfolio'],
  ['Helios', 'https://www.heliosmf.in/portfolio-disclosure/'],
  ['HSBC', 'https://www.assetmanagement.hsbc.co.in/en/mutual-funds/investor-resources/information-library'],
  ['ICICI', 'https://www.icicipruamc.com/news-and-media/downloads?currentTabFilter=Disclosures&&subCatTabFilter=MonthlyPortfolioDisclosures'],
  ['Invesco', 'https://invescomutualfund.com/literature-and-form?tab=Complete'],
  ['ITI', 'https://www.itiamc.com/statuory-disclosure'],
  ['Jio BlackRock', 'https://www.jioblackrockamc.com/statutory-disclosure/disclosures/monthly-portfolio-disclosure'],
  ['JM Financial', 'https://www.jmfinancialmf.com/downloads/Portfolio-Disclosure'],
  ['Kotak', 'https://www.kotakmf.com/Information/forms-and-downloads'],
  ['LIC', 'https://www.licmf.com/downloads/monthly-portfolio'],
  ['Mahindra Manulife', 'https://www.mahindramanulife.com/downloads#mandatory-disclosures'],
  ['Mirae', 'https://www.miraeassetmf.co.in/downloads/portfolio'],
  ['Monarch', 'https://www.monarchamc.in/forms-downloads/portfolio-holdings/monthly'],
  ['Motilal Oswal', 'https://www.motilaloswalmf.com/downloads/scheme-portfolio-details'],
  ['Navi', 'https://navi.com/mutual-fund/downloads/portfolio'],
  ['Nippon', 'https://mf.nipponindiaim.com/investor-service/downloads/factsheet-portfolio-and-other-disclosures'],
  ['NJ', 'https://downloads.njmutualfund.com/njmf_download.php?nme=127'],
  ['Old Bridge', 'https://oldbridgemf.com/statutory-disclosures.html'],
  ['PGIM', 'https://www.pgimindia.com/mutual-funds/disclosures/Portfolios/Monthly-Portfolio'],
  ['PPFAS', 'https://amc.ppfas.com/downloads/portfolio-disclosure/'],
  ['quant', 'https://quantmutual.com/statutory-disclosures'],
  ['Quantum', 'https://www.quantumamc.com/portfolio/combined/-1/1/0/0'],
  ['Samco', 'https://www.samcomf.com/StatutoryDisclosure'],
  ['SBI', 'https://www.sbimf.com/portfolios'],
  ['Shriram', 'https://www.shriramamc.in/investor-statutory-disclosures'],
  ['Sundaram', 'https://www.sundarammutual.com/Monthly-Fortnightly-Adhoc-Portfolios'],
  ['Tata', 'https://www.tatamutualfund.com/schemes-related'],
  ['Taurus', 'https://taurusmutualfund.com/monthly-portfolio'],
  ['Trust', 'https://www.trustmf.com/disclosures?activeTab=portfolio-disclosures'],
  ['Unifi', 'https://unifimf.com/statutorydocuments/#monthly-portfolio-disclosure'],
  ['Union', 'https://www.unionmf.com/about-us/downloads/monthly-portfolio'],
  ['UTI', 'https://www.utimf.com/downloads/consolidate-all-portfolio-disclosure'],
  ['Wealth Company', 'https://www.wealthcompanyamc.in/literature-forms/portfolio-documents/monthly/'],
  ['WhiteOak', 'https://mf.whiteoakamc.com/regulatory-disclosures/scheme-portfolios'],
  ['Zerodha', 'https://www.zerodhafundhouse.com/resources/disclosures']
];

var FH_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
var FH_PAGES = {};   // pages read in this run
var FH_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
var FH_ASSET_KEY = { 'Equity': 'eqIn', 'Foreign Equity': 'eqAb', 'Debt': 'debt', 'Money Market': 'mm', 'Cash': 'cash',
  'REIT/InvIT': 'reit', 'Gold': 'gold', 'Silver': 'silver', 'Fund Units': 'units', 'Other': 'other' };

/* =============================== run from the editor / triggers =============================== */

/** One-time: adds the tabs and the fund houses, sets the daily trigger, then fetches the latest month. Safe to run again. */
function fundHoldingsSetup() {
  var master = SpreadsheetApp.getActiveSpreadsheet();
  var book = fhBook_(master);
  var tabs = fhTabs_(book);
  var added = fhSyncFundHouses_(tabs.src, fhReadMfData_(master));
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'fundHoldingsDailyCheck') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('fundHoldingsDailyCheck').timeBased().atHour(FH_CFG.hour).everyDays(1).create();
  var inbox = fhInboxFolder_(book);
  Logger.log('Fund holdings: sheet ready - ' + book.getUrl() + ' - ' + added.length + ' fund houses added, daily trigger at ' + FH_CFG.hour + ':00 IST.' +
    (inbox ? ' Inbox folder for files the job cannot fetch itself: ' + inbox.getUrl() : '') + ' Fetching now...');
  fhRun_({ manual: true });
}

/**
 * Stops the job. From November 2026 the holdings are built by the open data repo instead
 * (github.com/jagadeeshkmanne/capital-friends-india-mf-data, which runs on GitHub's own machines and publishes the
 * same figures as plain JSON), and the app reads those directly, so nothing here needs to run any more.
 *
 * Only the triggers are removed: the tabs, this code and every month already saved stay exactly as they are, and
 * fundHoldingsSetup() puts the daily trigger back if it is ever needed again.
 */
function fundHoldingsOff() {
  var gone = [];
  ScriptApp.getProjectTriggers().forEach(function (t) {
    var fn = t.getHandlerFunction();
    if (fn === 'fundHoldingsDailyCheck' || fn === 'fundHoldingsContinue') { ScriptApp.deleteTrigger(t); gone.push(fn); }
  });
  var msg = gone.length ? 'Fund holdings job stopped: removed ' + gone.length + ' trigger(s) (' + gone.join(', ') + ').'
    : 'Fund holdings job was not running: no trigger of its own found.';
  Logger.log(msg + ' The sheet and every saved month are untouched. Run fundHoldingsSetup() to start it again.');
  return msg;
}

/** Fetches the latest month for every enabled fund house again (no email; see the Log tab and the execution log). */
function fundHoldingsRunNow() { fhRun_({ manual: true }); }

/** Finishes a month off: only the fund houses that have neither last month nor the month before yet, so a run does not
 *  spend its few minutes fetching the others again, and no file that is already saved is fetched twice. Use it to catch up. */
function fundHoldingsRunPending() { fhRun_({ manual: true, pending: true }); }

/** Matches every saved scheme to its AMFI funds again, from the names already saved. No file is fetched, so it takes seconds.
 *  Run it after a change in how names are matched, or after pinning a name in a Codes cell: "<scheme code>=<the name AMFI
 *  uses>", where the scheme code is the part of the Scheme ID after the "|" (for example YO27=Motilal Oswal Asset Allocation FOF- C). */
function fundHoldingsRelink() {
  var ss = SpreadsheetApp.getActiveSpreadsheet(), book = fhBook_(ss), tabs = fhTabs_(book);
  var x = fhRelink_(tabs, fhReadMfData_(ss), fhReadSources_(tabs.src));
  if (!x.total) { Logger.log('Fund holdings relink: nothing is saved yet'); return; }
  Logger.log('Fund holdings relink: ' + x.total + ' schemes, ' + (x.total - x.none.length) + ' matched to a fund (' + x.changed + ' changed, ' + x.placed +
    ' of them newly matched), ' + x.removed + ' duplicate row(s) removed, ' + x.none.length + ' still without a fund' +
    (x.none.length ? ':\n- ' + x.none.slice(0, 60).map(function (r) { return r[0] + ' = ' + r[1]; }).join('\n- ') : '.'));
}

/** The matching itself: for every saved scheme, the name in the Codes cell, then the one in FH_PINS, then the name it was saved
 *  under - the first that finds a fund. Every run ends with it, so a name pinned in the sheet takes effect by the next day. */
function fhRelink_(tabs, mf, srcs) {
  var pins = {}, head = FH_HEAD.breakdown.length, last = tabs.breakdown.getLastRow();
  srcs.forEach(function (s) { pins[s.name.toLowerCase()] = s.codes; });
  var rows = last > 1 ? fhReadRows_(tabs.breakdown, head, last).filter(function (r) { return r[0]; }) : [], changed = 0, placed = 0, used = {};
  var codeOf = function (r) { return String(r[0]).slice(String(r[2]).length + 1); };
  var found = rows.map(function (r) {
    r[4] = fhMonthStr_(r[4]);
    var house = String(r[2]), code = codeOf(r), pin = fhFindCode_(pins[house.toLowerCase()] || [], code);
    var names = [pin && pin.name, fhPinName_(house, code, r[1]), r[1]], codes = [];
    for (var i = 0; i < names.length && !codes.length; i++) if (names[i]) codes = fhMatch_(mf, house, names[i]);
    codes.forEach(function (c) { used[house + '|' + r[4] + '|' + c] = 1; });
    return codes;
  });
  // A scheme none of those names placed is tried under its code, when the code is a name itself (fhCodeName_) - as in fhPlace_,
  // only for a fund no other scheme of the fund house has for the month.
  rows.forEach(function (r, n) {
    var house = String(r[2]), cn = found[n].length || /segregated/i.test(r[1]) ? '' : fhCodeName_(codeOf(r));
    var codes = cn ? fhMatch_(mf, house, cn) : [];
    if (!codes.length || codes.some(function (c) { return used[house + '|' + r[4] + '|' + c]; })) return;
    codes.forEach(function (c) { used[house + '|' + r[4] + '|' + c] = 1; });
    found[n] = codes;
  });
  rows.forEach(function (r, n) {
    var now = found[n].join(', '), was = String(r[3] || '');
    if (now !== was) { changed++; if (!was) placed++; }
    r[3] = now;
  });
  var kept = fhOnePerFund_(rows);
  if (changed || kept.length !== rows.length) fhWriteRows_(tabs.breakdown, kept, head, last);
  return { total: kept.length, changed: changed, placed: placed, removed: rows.length - kept.length, none: kept.filter(function (r) { return !r[3]; }) };
}

/** Is it complete? Writes one row per fund house to the MF_Holdings_Check tab: how many schemes AMFI lists for it, how many
 *  of them have holdings, and what is off. Fetches nothing and changes nothing else, so it can be run at any time. */
function fundHoldingsCheck() {
  var ss = SpreadsheetApp.getActiveSpreadsheet(), book = fhBook_(ss), tabs = fhTabs_(book);
  var mf = fhReadMfData_(ss), srcs = fhReadSources_(tabs.src);
  var key = fhKey_(fhPrevMonth_(fhMonthOf_(new Date())));
  var live = Date.now() - 45 * 24 * 3600 * 1000;   // AMFI still publishes a NAV for it, so the scheme has not matured

  var last = tabs.breakdown.getLastRow(), got = {};   // what MF_Breakdown holds, by fund house
  (last > 1 ? fhReadRows_(tabs.breakdown, FH_HEAD.breakdown.length, last) : []).forEach(function (r) {
    if (!r[0]) return;
    var k = String(r[2] || '').toLowerCase(), G = got[k] = got[k] || { n: 0, old: 0, nc: 0, codes: {}, bad: [] };
    G.n++;
    if (fhMonthStr_(r[4]) < key) G.old++;
    var codes = String(r[3] || '').split(/\s*,\s*/).filter(Boolean);
    if (!codes.length) G.nc++;
    codes.forEach(function (c) { G.codes[c] = 1; });
    var t = Number(r[23]) || 0;
    if (t < 99.5 || t > 100.5) G.bad.push(String(r[1]).slice(0, 40) + ' ' + fhRound_(t, 1) + '%');
  });

  var rows = [], T = { sch: 0, saved: 0, miss: 0, cov: 0, all: 0, bad: 0, nc: 0 };
  srcs.forEach(function (s) {
    var G = got[s.name.toLowerCase()] || { n: 0, old: 0, nc: 0, codes: {}, bad: [] }, schemes = {};
    (mf.byHouse[s.name.toLowerCase()] || []).forEach(function (x) {
      var d = Object.prototype.toString.call(x.nav) === '[object Date]' ? x.nav.getTime() : 0;
      if (d && d < live) return;
      (schemes[x.norm] = schemes[x.norm] || { name: x.name, codes: [] }).codes.push(x.code);
    });
    var names = Object.keys(schemes), miss = [], cov = 0, all = 0;
    names.forEach(function (nm) {
      var c = schemes[nm].codes, hit = c.filter(function (x) { return G.codes[x]; }).length;
      all += c.length; cov += hit;
      if (!hit) miss.push(schemes[nm].name);
    });
    rows.push([s.name, !s.enabled ? 'off' : s.format ? (s.lastMonth || '-') : 'no rule', names.length, G.n, miss.length,
      all ? fhRound_(cov * 100 / all, 1) : '', G.bad.length, G.nc, G.old,
      fhCheckNote_(s, G, miss.length), miss.slice(0, 40).join('; ')]);
    T.sch += names.length; T.saved += G.n; T.miss += miss.length; T.cov += cov; T.all += all; T.bad += G.bad.length; T.nc += G.nc;
  });
  rows.sort(function (a, b) {   // worst first, so what needs doing is at the top
    var x = a[5] === '' ? -1 : a[5], y = b[5] === '' ? -1 : b[5];
    return x - y || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0);
  });
  var done = T.sch ? fhRound_((T.sch - T.miss) * 100 / T.sch, 1) : 0;
  rows.unshift(['ALL FUND HOUSES', fhLabel_(fhParseKey_(key)), T.sch, T.saved, T.miss,
    T.all ? fhRound_(T.cov * 100 / T.all, 1) : '', T.bad, T.nc, '',
    done + '% of the schemes AMFI lists have holdings', '']);

  var sh = book.getSheetByName(FH_CFG.tabs.check);
  if (!sh) sh = book.insertSheet(FH_CFG.tabs.check, book.getNumSheets());
  if (sh.getLastRow() === 0) {
    sh.getRange(1, 1, 1, FH_HEAD.check.length).setValues([FH_HEAD.check]).setFontWeight('bold');
    sh.setFrozenRows(1);
    sh.getRange(1, 2, sh.getMaxRows(), 1).setNumberFormat('@');
  }
  fhWriteRows_(sh, rows, FH_HEAD.check.length, sh.getLastRow());
  Logger.log('Fund holdings check (' + fhLabel_(fhParseKey_(key)) + '): ' + done + '% of ' + T.sch + ' schemes have holdings - ' +
    T.miss + ' missing, ' + T.bad + ' not adding to 100%, ' + T.nc + ' without AMFI codes. Row per fund house: the ' +
    FH_CFG.tabs.check + ' tab - ' + book.getUrl());
}

/** One line saying what that fund house needs. */
function fhCheckNote_(s, G, miss) {
  if (!s.enabled) return 'Switched off in the Enabled cell';
  if (!s.format) return 'No rule yet - this fund house has no URL format';
  if (!G.n) return 'Nothing saved yet' + (s.lastMonth ? '' : ' - not reached yet, or no file found');
  var w = [];
  if (miss) w.push(miss + ' scheme' + (miss > 1 ? 's' : '') + ' with no holdings');
  if (G.nc) w.push(G.nc + ' saved without AMFI codes (put the AMFI name after = in the Codes cell)');
  if (G.bad.length) w.push(G.bad.length + ' not adding to 100%: ' + G.bad.slice(0, 3).join(', '));
  if (G.old) w.push(G.old + ' still on an older month');
  return w.length ? w.join('; ') : 'Complete';
}

/** Daily trigger. */
function fundHoldingsDailyCheck() { fhRun_({ manual: false }); }

/** One-off trigger made by a run that ran out of time: carries on with the fund houses still waiting. */
function fundHoldingsContinue() { fhRun_({ manual: false }); }

/* =============================== the run =============================== */

function fhRun_(opt) {
  var props = PropertiesService.getScriptProperties();
  var t0 = Date.now(), busy = Number(props.getProperty('FH_RUNNING') || 0);
  if (busy && t0 - busy < 7 * 60 * 1000) { Logger.log('Fund holdings: another run is still going - skipped'); return; }
  var day = Utilities.formatDate(new Date(), 'Asia/Kolkata', 'yyyy-MM-dd'), used = String(props.getProperty('FH_DAY_MS') || '').split('|');
  var usedMs = used[0] === day ? Number(used[1]) || 0 : 0;
  if (!opt.manual && usedMs >= FH_CFG.dailyMs) {
    fhDeleteTriggers_('fundHoldingsContinue');
    Logger.log('Fund holdings: today\'s run time is used up - continuing tomorrow');
    return;
  }
  props.setProperty('FH_RUNNING', String(t0));
  // Apps Script stops any run at six minutes, and a run stopped that way saves nothing and books nothing. So until this run
  // ends it counts as a full six minutes of the day's allowance, and its follow-up is booked now rather than at the end.
  props.setProperty('FH_DAY_MS', day + '|' + (usedMs + 6 * 60 * 1000));
  var died = props.getProperty('FH_AT') || '';   // the fund house the last run was reading when it was stopped
  if (died) props.deleteProperty('FH_AT');
  var stuck = props.getProperty('FH_STUCK') || '';   // the fund house the last run ran out of time in without reading anything new
  try {
    fhDeleteTriggers_('fundHoldingsContinue');
    ScriptApp.newTrigger('fundHoldingsContinue').timeBased().after(8 * 60 * 1000).create();
  } catch (e0) { Logger.log('Fund holdings: the safety follow-up was not booked: ' + e0.message); }
  FH_PAGES = {};
  var ss = SpreadsheetApp.getActiveSpreadsheet();   // the master DB: only MF_Data is read
  var R = { t0: t0, log: [], problems: [], manual: !!opt.manual, resume: !opt.manual || !!opt.pending, ok: 0, rows: 0, have: {} };
  var target = fhPrevMonth_(fhMonthOf_(new Date())), prevKey = fhKey_(fhPrevMonth_(target));
  R.target = fhKey_(target);
  var book = null, tabs = null, srcs = [], done = { schemes: [], src: [] }, stopped = false;
  try {
    book = fhBook_(ss);
    R.book = book;
    tabs = fhTabs_(book);
    var mf = fhReadMfData_(ss);
    var added = fhSyncFundHouses_(tabs.src, mf);
    if (added.length && !added.first) R.problems.push('New fund house in MF_Data, no holdings rule yet: ' + added.join(', ') + ' (MF_Holdings_Sources tab)');
    fhMcapCheck_(tabs.mcap, R, target);
    var mcap = fhMcapMap_(tabs.mcap);
    srcs = fhReadSources_(tabs.src);
    fhAgain_(props, srcs, R);
    fhState_(tabs, R);
    if (opt.pending) {   // "pending" is a pass of its own: what this run does not get to, the follow-up runs do, though it was checked earlier today
      srcs.forEach(function (s) {
        if (!s.enabled || !s.format || s.lastMonth >= prevKey || !s.checked) return;
        tabs.src.getRange(s.row, 8).setValue('');
        s.checked = 0;
      });
    }
    srcs.forEach(function (s) {   // a save that was stopped partway can leave a scheme listed without its holdings rows: read that fund house again
      var lost = s.lastMonth ? fhHave_(R, s.name, s.lastMonth).lost : 0;
      if (!lost) return;
      fhLog_(R, s.lastMonth, s.name, '', 'INFO', '', '', lost + ' scheme(s) have no holdings rows left (a save that was stopped partway) - reading the fund house again');
      s.lastMonth = ''; s.checked = 0;
    });
    for (var i = 0; i < srcs.length; i++) {
      var s = srcs[i];
      if (!s.enabled || !s.format) continue;
      if (!R.manual && s.lastMonth >= R.target) continue;
      if (opt.pending && s.lastMonth >= prevKey) continue;   // "pending": only the fund houses that have neither month yet
      if (!R.manual && s.checked && t0 - s.checked < 20 * 3600 * 1000) continue;   // checked today already (a follow-up run)
      if (s.name === died) {   // the run before this one was stopped by the 6 minute limit while reading it: not again today
        fhLog_(R, R.target, s.name, '', 'ERROR', '', '', 'The last run was stopped by the 6 minute limit while reading this fund house - left for tomorrow');
        done.src.push({ row: s.row, src: s, last: null, status: 'ERROR: the last run ran out of time here - tried again tomorrow', codes: null });
        continue;
      }
      if (Date.now() - t0 > FH_CFG.budgetMs || fhOver_(R)) { stopped = true; break; }
      props.setProperty('FH_AT', s.name);
      var res = fhFundHouse_(s, target, mf, mcap, R);
      // Out of time partway through a fund house is normal: the next run goes on. Out of time before reading anything new,
      // twice in a row, is not: it is left for tomorrow so the runs do not go round in circles on it.
      var idle = res.cut && !res.schemes.some(function (sc) { return !sc.bad; });
      if (idle && stuck === s.name) { res.cut = false; res.stuck = true; idle = false; }
      var mark = idle ? s.name : stuck === s.name ? '' : stuck;
      if (mark !== stuck) { stuck = mark; if (mark) props.setProperty('FH_STUCK', mark); else props.deleteProperty('FH_STUCK'); }
      fhCollect_(s, res, done, R);
      if (res.cut || res.stuck) { stopped = true; break; }
    }
  } catch (e) {
    R.problems.push('The run stopped: ' + (e && e.message || e));
    fhLog_(R, R.target, '', '', 'ERROR', '', '', String(e && e.stack || e).slice(0, 500));
  }
  props.deleteProperty('FH_AT');
  try {
    if (tabs) fhFlush_(tabs, done, R);
  } catch (e2) {
    R.problems.push('Saving stopped partway: ' + (e2 && e2.message || e2) + ' - the next run reads again whatever did not get saved');
    fhLog_(R, R.target, '', '', 'ERROR', '', '', 'save: ' + String(e2 && e2.stack || e2).slice(0, 500));
  }
  usedMs += Date.now() - t0;
  props.setProperty('FH_DAY_MS', day + '|' + usedMs);
  try {
    fhDeleteTriggers_('fundHoldingsContinue');   // the safety follow-up is not needed: this run got to its end
    if (stopped && usedMs < FH_CFG.dailyMs) {
      ScriptApp.newTrigger('fundHoldingsContinue').timeBased().after(60 * 1000).create();
      fhLog_(R, R.target, '', '', 'INFO', '', '', 'Out of time - continuing in a minute');
    } else if (stopped) fhLog_(R, R.target, '', '', 'INFO', '', '', 'Today\'s run time is used up - the rest continues tomorrow');
  } catch (e3) { R.problems.push('Could not schedule the follow-up run: ' + e3.message); }
  try {   // matched again at the end of every run: a name pinned in a Codes cell, or a fund AMFI has since listed, takes effect by itself
    if (tabs && mf && Date.now() - t0 < 5 * 60 * 1000) {
      var rl = fhRelink_(tabs, mf, srcs);
      if (rl.changed || rl.removed) fhLog_(R, R.target, '', '', 'INFO', '', '', 'Matched again: ' + rl.changed + ' scheme(s) changed their funds (' + rl.placed + ' newly matched), ' + rl.removed + ' duplicate row(s) removed');
    }
  } catch (e6) { Logger.log('Fund holdings: matching again failed: ' + e6.message); }
  try { fhMissingCheck_(srcs, target, R); } catch (e4) { Logger.log('missing check: ' + e4.message); }
  try { if (book) fhWriteLog_(book, R.log); } catch (e5) { Logger.log('Fund holdings log not written: ' + e5.message); }
  props.deleteProperty('FH_RUNNING');
  fhMail_(R, target, book || ss);
  Logger.log('Fund holdings: ' + R.ok + ' schemes saved' + (stopped ? ', more in the follow-up run' : '') +
    (R.problems.length ? '. To look at:\n- ' + R.problems.join('\n- ') : '. No problems.'));
}

/** True once a run should stop fetching: late in its six minutes, or with enough rows waiting to be saved. */
function fhOver_(R, extra) {
  return Date.now() - R.t0 > FH_CFG.cutMs || (R.rows || 0) + (extra || 0) > FH_CFG.rowsPerRun;
}

/** What is already saved, read once at the start of a run: per fund house and month, the schemes MF_Breakdown lists whose
 *  holdings rows are still in MF_Holdings, and the files they came from - so a run that carries on after another does not
 *  fetch those files again. A scheme listed without its holdings rows (a save that was stopped partway) is counted as lost. */
function fhState_(tabs, R) {
  var last = tabs.holdings.getLastRow(), held = {};
  (last > 1 ? fhReadRows_(tabs.holdings, 2, last) : []).forEach(function (r) { if (r[0]) held[r[0] + '\u0001' + fhMonthStr_(r[1])] = 1; });
  var bl = tabs.breakdown.getLastRow(), have = {};
  (bl > 1 ? fhReadRows_(tabs.breakdown, FH_HEAD.breakdown.length, bl) : []).forEach(function (r) {
    if (!r[0]) return;
    var id = String(r[0]), month = fhMonthStr_(r[4]), hk = String(r[2]).toLowerCase() + '\u0001' + month;
    var since = R.again && R.again[String(r[2]).toLowerCase()];
    if (since && fhTime_(r[25]) < since) return;   // saved before this fund house was marked to be read again: as if not there
    var H = have[hk] = have[hk] || { ids: {}, src: {}, nums: {}, codes: {}, lost: 0 };
    if (!held[id + '\u0001' + month]) { H.lost++; return; }
    H.ids[id] = 1;
    if (r[24]) H.src[fhSrcKey_(r[24])] = 1;
    var n = r[3] ? String(r[3]) + '\u0001' + r.slice(5, 24).join('|') : '';
    if (n && !H.nums[n]) H.nums[n] = id;
    if (r[3] && !H.codes[String(r[3])]) H.codes[String(r[3])] = id;
  });
  R.have = have;
}

var FH_NONE = { ids: {}, src: {}, nums: {}, codes: {}, lost: 0 };
function fhTime_(v) { return Object.prototype.toString.call(v) === '[object Date]' ? v.getTime() : 0; }

/** Schemes whose fund house names them differently from AMFI, by fund house and scheme code (the part of the Scheme ID after
 *  the "|") - or, where the code changes every month (WhiteOak's ends in a stamp), by the name the file gives: the name here is
 *  the one MF_Data has. A name put in the fund house's Codes cell ("<code>=<name>") comes first, so one can be added or
 *  corrected in the sheet without a deploy. Checked against MF_Data on 3 Dec 2026: every one finds its fund. */
var FH_PINS = {
  'Axis': { 'AXISBLI': 'Axis BSE India Sectors Leaders Index Fund', 'AXISIFD': 'Axis Strategic Bond Fund', 'AXISTAA': 'Axis Treasury Advantage Fund' },
  'Aditya Birla': { 'ABSLUS03': 'Aditya Birla Sun Life US Treasury 1-3 Year Bond ETFs Fund Of Funds', 'ABSLUS10': 'Aditya Birla Sun Life US Treasury 3-10 Year Bond ETFs Fund Of Funds' },
  'Baroda BNP': { 'T0ME43': 'Baroda BNP Paribas Income Plus Arbitrage Active FOF', 'T0ME48': 'Baroda BNP Paribas Best-in-Class Strategy Fund' },
  'Canara Robeco': { 'BF': 'Canara Robeco Banking and Financials Services Fund' },
  // the debt categories were renamed in 2026 (Low Duration -> Ultra Short to Short Term, ... Duration -> ... Term); MF_Data has the old names
  'Edelweiss': { 'EDFF32': 'BHARAT Bond ETF FOF - April 2032', 'EDFF33': 'BHARAT Bond ETF FOF - April 2033',
    'EDCF28': 'Edelweiss CRISIL IBX AAA Financial Services - Jan 2028 Index Fund', 'EEIAFF': 'Edelweiss Income Plus Arbitrage Active Fund of Funds',
    'EENLMG': 'Edelweiss Nifty LargeMidcap 250 Plus 8-13 yr G-Sec 70-30 Index Fund' },
  'Franklin': { 'FICBF': 'Franklin India Corporate Debt Fund', 'FIFIRF': 'Franklin India Floating Rate Fund', 'FIGF': 'Franklin India Government Securities Fund',
    'FIIF-NSE': 'Franklin India Index Fund- NSE Nifty 50 Index Fund', 'FILTF': 'Franklin India Long Duration Fund', 'FIMLTF': 'Franklin India Medium to Long Duration Fund',
    'FIUSST': 'Franklin India Low Duration Fund', 'FIUSTF': 'Franklin India Ultra Short Duration Fund' },
  'Groww': { 'EV': 'Groww Nifty EV & New Age Automotive ETF FOF' },
  'Kotak': { 'KGI': 'Kotak Gilt Fund -Investment' },
  'LIC': { 'LEULIS': 'LIC MF ULIS' },
  'Motilal Oswal': { 'YO27': 'Motilal Oswal Asset Allocation FOF- C', 'YO44': 'Motilal Oswal Developed Market Ex US ETFs Fund of Funds' },
  'Navi': { 'Navi Nifty SmallCap250 Momentum Qlty 100': 'Navi Nifty Smallcap 250 Momentum quality index fund' },
  'PGIM': { 'PGIM India Global Select Real Estate Sec. FOF': 'PGIM India Global Select Real Estate Securities Fund of Fund' },
  'SBI': { 'CRIIBXSDLIndexJune34': 'SBI Crisil - IBX SDL Index - June 2034 Index Fund', 'SEHF': 'SBI Aggresive Hybrid Fund',   // "Aggresive" is how MF_Data spells it
    // each plan's sheet is titled only "SBI Fixed Maturity Plan": the series is in the sheet's name
    'SFMP- Series 1': 'SBI Fixed Maturity Plan (FMP) - Series 1', 'SFMP- Series 6': 'SBI Fixed Maturity Plan (FMP) - Series 6', 'SFMP- Series 34': 'SBI Fixed Maturity Plan (FMP) - Series 34',
    'SFMP- Series 53': 'SBI Fixed Maturity Plan (FMP) - Series 53', 'SFMP- Series 54': 'SBI Fixed Maturity Plan (FMP) - Series 54', 'SFMP- Series 55': 'SBI Fixed Maturity Plan (FMP) - Series 55',
    'SFMP- Series 57': 'SBI Fixed Maturity Plan (FMP) - Series 57', 'SFMP- Series 58': 'SBI Fixed Maturity Plan (FMP) - Series 58', 'SFMP- Series 60': 'SBI Fixed Maturity Plan (FMP) - Series 60',
    'SFMP- Series 61': 'SBI Fixed Maturity Plan (FMP) - Series 61' },
  'Tata': { 'TFF': 'Tata Treasury Advantage Fund', 'TGSFR': 'Tata Gilt Securities Fund', 'TNSIFDEC27': 'Tata Nifty SDL Plus AAA PSU Bond Dec 6040 Index Fund' },
  'WhiteOak': { 'WhiteOak Diversified Equity Small Cap Active FOF': 'WhiteOak Capital Diversified Equity Small Cap Active FOF',
    'WhiteOak Capital Pharma and Healthcare Fund': 'WhiteOak Capital Pharma and Heathcare Fund' },   // "Heathcare" is how MF_Data spells it
  'Zerodha': { 'ZEN50- Monthly Portfolio': 'Zerodha CASE Nifty 50 ETF' }
};

/** The name pinned in FH_PINS for a fund house's scheme: by its code, else by the name its file gives. '' when there is none. */
function fhPinName_(house, code, name) {
  var out = '';
  [code, name].forEach(function (key) {
    var want = String(key || '').toLowerCase();
    if (!want || out) return;
    Object.keys(FH_PINS).forEach(function (k) {
      if (out || !fhHasWords_(house, k)) return;
      Object.keys(FH_PINS[k]).forEach(function (c) { if (c.toLowerCase() === want) out = FH_PINS[k][c]; });
    });
  });
  return out;
}

/** Files a fund house lists only to a browser, handed over here instead of in a links file: used exactly like the lines of a
 *  links file in the inbox. JM's page shows five files at a time, and the October links file had only its first five. A link
 *  names its month, so these are ignored once October is over - take them out then. */
var FH_LINKS = {
  'JM Financial': [
    'Monthly%20Portfolio%20-%20JM%20Large%20and%20Midcap%20Fund%20-%20Oct%2031,%202026.xlsx',
    'Monthly%20Portfolio%20-%20JM%20Focused%20Fund%20-%20Oct%2031,%202026.xlsx',
    'Monthly%20Portfolio%20-%20JM%20Flexi%20cap%20Fund%20-%20Oct%2031,%202026.xlsx',
    'Monthly%20Portfolio%20-%20JM%20ELSS%20-%20Tax%20Saver%20Fund%20-%20Oct%2031,%202026.xlsx',
    'Monthly%20Portfolio%20-%20JM%20Arbitrage%20Fund%20%20Oct%2031,%202026.xlsx',
    'Monthly%20%20Portfolio-%20JM%20Short%20Term%20Fund%20-%20Oct%2031,%202026.xlsx',
    'Monthly%20%20Portfolio-%20JM%20Liquid%20Fund%20-%20Oct%2031,%202026.xlsx',
    'Monthly%20%20Portfolio%20JM%20Dynamic%20Term%20Fund%20-Oct%2031,%202026.xlsx',
    'Monthly%20%20Portfolio%20-%20JM%20Value%20Fund%20-%20Oct%2031,%202026.xlsx',
    'Monthly%20%20%20Portfolio-%20JM%20Ultra%20Short%20to%20Short%20Term%20Fund%20-%20Oct%2031,%202026.xlsx',
    'Monthly%20%20%20Portfolio-%20JM%20Overnight%20Fund%20-%20Oct%2031,%202026.xlsx',
    'Monthly%20%20%20Portfolio-%20JM%20Medium%20to%20Long%20Term%20Fund%20-%20Oct%2031,%202026.xlsx'
  ].map(function (f) { return 'https://www.jmfinancialmf.com/CMS/downloads/Portfolio%20Disclosure/Monthly%20Portfolio%20of%20Schemes/' + f; })
};

/** Fund houses to read once more from scratch: a change in how scheme names or ids are read only reaches a fund house when
 *  its files are read again. The runs after a deploy do it, a fund house at a time, and forget it once done. To do it again
 *  for another list, change the id. A fund house that was read from a file dropped in the inbox is read from that file again:
 *  it is looked for in the inbox's "used <month>" folder too, so nothing has to be uploaded twice. */
var FH_REREAD = { id: '2026-12-cash-totals', houses: ['Mahindra Manulife', 'Jio BlackRock', 'JM Financial'] };   // before: '2026-12-tata-sheets' (Tata), '2026-12-groww-arbitrage' (Groww), '2026-12-names' (DSP, Groww, HSBC, LIC, Motilal Oswal, Nippon India, Quantum, UTI, Zerodha)

/** Marks those fund houses (once per id, kept in the Script Property FH_REREAD) and treats a marked one as never read:
 *  both months are tried and nothing saved before the mark counts as already there. */
function fhAgain_(props, srcs, R) {
  var st = null;
  try { st = JSON.parse(props.getProperty('FH_REREAD') || 'null'); } catch (e) { st = null; }
  if (!st || st.id !== FH_REREAD.id) {
    st = { id: FH_REREAD.id, since: R.t0, left: [] };
    srcs.forEach(function (s) {
      if (s.lastMonth && FH_REREAD.houses.some(function (h) { return fhHasWords_(s.name, h); })) st.left.push(s.name);
    });
    props.setProperty('FH_REREAD', JSON.stringify(st));
    if (st.left.length) fhLog_(R, R.target, '', '', 'INFO', '', '', 'To be read again from scratch (a fix in how their files are read): ' + st.left.join(', '));
  }
  R.again = {};
  R.againState = st;
  (st.left || []).forEach(function (n) { R.again[String(n).toLowerCase()] = st.since; });
  srcs.forEach(function (s) {
    var since = R.again[s.name.toLowerCase()];
    if (!since) return;
    s.lastMonth = '';                         // like a fund house never read: last month, then the month before
    if (s.checked < since) s.checked = 0;     // not tried since it was marked
  });
}
function fhHave_(R, house, month) { return (R.have && R.have[String(house).toLowerCase() + '\u0001' + month]) || FH_NONE; }

/** A saved file's address in a form that still matches next time: no "?..." after a file name, no extension (a .xls can come
 *  back as .xlsx), lower case. A workbook inside a zip is "<zip>#<its name inside>". */
function fhSrcKey_(u) {
  var p = String(u || '').split('#'), path = p[0].replace(/\?.*$/, '');
  var base = fhDecode_(/\.(xlsx|xls|zip)$/i.test(path) ? path : p[0]).replace(/\.(xlsx|xls|zip)$/i, '');   // NJ keeps the file name in the query
  return (base + (p.length > 1 ? '#' + p.slice(1).join('#') : '')).toLowerCase();
}

/** A scheme's split as one string: two rows of one fund house with the same fund codes and the same split are one scheme
 *  read from two files. */
function fhNums_(b) {
  return [b.eqIn, b.eqAb, b.arb, b.debt, b.mm, b.cash, b.reit, b.gold, b.silver, b.units, b.other, b.large, b.mid, b.small,
    b.capNA, b.india, b.abroad, b.stocks, b.total].join('|');
}

/** One fund house: last month, or the month before when last month isn't out yet and we don't have that one either. */
function fhFundHouse_(s, target, mf, mcap, R) {
  var months = [target], prev = fhPrevMonth_(target);
  if (R.manual || !s.lastMonth || s.lastMonth < fhKey_(prev)) months.push(prev);
  var res = null, failed = null;
  for (var i = 0; i < months.length; i++) {
    res = fhTryMonth_(s, months[i], R);
    if (res.status !== 'OK' && !res.cut) res = fhPasted_(s, months[i], res, R);  // the site didn't give everything: links pasted in the Notes cell
    if (res.status !== 'OK' && !res.cut) res = fhInbox_(s, months[i], res, R);   // then a file you dropped in the inbox folder
    if (res.cut || res.schemes.length || res.had) break;
    if (res.status !== 'NOT_PUBLISHED' && !failed) failed = res;   // the newest month went wrong: the month before is still tried
  }
  if (failed && !res.cut && !res.schemes.length && !res.had) res = failed;   // nothing for either month: say what went wrong
  res.schemes.forEach(function (sc) { fhFinishScheme_(s, sc, res.month, mf, mcap, R); });
  fhPlace_(s, res, mf, R);
  // One row per scheme. A fund house can publish a scheme twice (Bajaj: a workbook of everything as well as a file per scheme):
  // the same fund codes with the same split is the same scheme, and the first one read is kept.
  var H = fhHave_(R, s.name, res.month), ids = {}, nums = {};
  res.schemes = res.schemes.filter(function (sc) {
    if (sc.bad) return true;
    if (ids[sc.id]) return false;
    var codes = sc.fundCodes.join(', '), n = codes ? codes + '\u0001' + fhNums_(sc.b) : '';
    if (n && (nums[n] || (R.resume && H.nums[n] && H.nums[n] !== sc.id))) return false;
    ids[sc.id] = 1;
    if (n) nums[n] = 1;
    return true;
  });
  return res;
}

/** Download and read every scheme file of one fund house for one month. Status: OK, PARTIAL, NOT_PUBLISHED or ERROR. */
function fhTryMonth_(s, m, R) {
  var key = fhKey_(m), out = { status: 'ERROR', month: key, schemes: [], newCodes: [], detail: '', had: 0 };
  if (/^auto$/i.test(s.format)) return fhTryAuto_(s, m, R);
  var hasCode = /\{CODE\}/.test(s.format), wild = /\{\*\}/.test(s.format);
  var list = hasCode ? s.codes.slice() : [{ code: '', name: '' }];
  if (wild && !s.page) { out.detail = 'The URL format has {*}: it needs a disclosure page to find the links'; fhLog_(R, key, s.name, '', 'ERROR', '', s.format, out.detail); return out; }
  if (!list.length && !wild) { out.detail = 'The URL format has {CODE} but the Codes cell is empty'; fhLog_(R, key, s.name, '', 'ERROR', '', s.format, out.detail); return out; }
  var have = R.resume ? fhHave_(R, s.name, key).src : {};   // files an earlier run saved for this month are not fetched again
  var take = function (got) { out.schemes = out.schemes.concat(got.schemes); out.had += got.had || 0; if (got.cut) out.cut = true; };
  var missing = [], errors = 0, probeMissed = wild, seen = {}, tried = 0;
  for (var i = 0; i < list.length && !wild && !out.cut; i++) {
    var k = list[i], url = fhFill_(s.format, m, k.code);
    if (have[fhSrcKey_(url)]) { out.had++; seen[k.code] = 1; continue; }
    if (fhOver_(R)) { out.cut = true; break; }   // out of time: what was read is saved, the next run reads the rest
    var got = fhFile_(url, k, s, key, R);
    tried++;
    if (got.missing) {
      if (tried === 1 && !out.had) { probeMissed = true; break; }   // the first scheme isn't there: not published yet (or the format changed)
      missing.push(k); continue;
    }
    if (!got.ok) { errors++; continue; }
    seen[k.code] = 1;
    take(got);
  }
  // The disclosure page: a new scheme's code, or this month's links when the URL format didn't work.
  if (s.page && (hasCode || probeMissed) && !out.cut) {
    var diag = R.target && key < R.target ? [] : null;   // the older month should be there by now: if not, say what the page holds
    var links = fhPageLinks_(s.page, s.format, m, R, s.name, diag);
    if (probeMissed && !wild && links.length) fhLog_(R, key, s.name, '', 'CHECK', '', s.page, 'The URL format gave no file but the page has ' + links.length + ' links for the month - check the URL format');
    if (!links.length && diag && diag.length && !out.had && !out.schemes.length) fhLog_(R, key, s.name, '', 'INFO', '', String(s.page).slice(0, 200), 'No ' + fhLabel_(m) + ' link on the page. What the page holds: ' + diag.join(' || '));
    links.forEach(function (L) {
      if (out.cut || seen[L.code || L.url]) return;
      var known = L.code ? fhFindCode_(list, L.code) : null;
      if (!probeMissed && known && missing.indexOf(known) < 0) return;   // already tried (saved, or failed for another reason)
      if (have[fhSrcKey_(L.url)]) {
        out.had++; seen[L.code || L.url] = 1;
        if (known && missing.indexOf(known) >= 0) missing.splice(missing.indexOf(known), 1);
        return;
      }
      if (fhOver_(R)) { out.cut = true; return; }
      // The link's own title names the scheme only when the link carries the scheme's code. Otherwise it is the title of a
      // whole file ("Monthly portfolio"), and every scheme in the file would be given it: the sheet's own name comes first.
      var got2 = fhFile_(L.url, { code: L.code, name: known ? known.name : L.code ? L.title : '', title: L.title }, s, key, R);
      if (!got2.ok) { if (!got2.missing) errors++; return; }
      seen[L.code || L.url] = 1;
      take(got2);
      if (known && missing.indexOf(known) >= 0) missing.splice(missing.indexOf(known), 1);
      else if (L.code && !known) { out.newCodes.push({ code: L.code, name: L.title }); fhLog_(R, key, s.name, L.code, 'NEW_CODE', '', L.url, 'New scheme added to the Codes cell: ' + (L.title || L.code)); }
    });
  }
  missing.forEach(function (k) { fhLog_(R, key, s.name, k.code, 'MISSING', '', fhFill_(s.format, m, k.code), 'No file for this scheme this month (closed or renamed?)'); });
  if (out.cut) { out.status = 'PARTIAL'; out.detail = (out.schemes.length + out.had) + ' file(s) so far'; return out; }
  if (!out.schemes.length && !out.had) {
    out.status = probeMissed && !errors ? 'NOT_PUBLISHED' : 'ERROR';
    out.detail = probeMissed ? 'No ' + fhLabel_(m) + ' file yet' : 'No scheme could be read';
    return out;
  }
  out.status = errors || missing.length ? 'PARTIAL' : 'OK';
  out.detail = out.schemes.length + ' schemes' + (missing.length ? ', missing: ' + missing.map(function (k) { return k.code; }).join(' ') : '') + (errors ? ', ' + errors + ' could not be read' : '');
  return out;
}

/** "auto": this month's portfolio-looking links on the disclosure page(s), each file read like any other. */
function fhTryAuto_(s, m, R) {
  var key = fhKey_(m), out = { status: 'NOT_PUBLISHED', month: key, schemes: [], newCodes: [], detail: '', had: 0 }, errors = 0;
  if (!s.page) { out.status = 'ERROR'; out.detail = 'auto needs a disclosure page'; return out; }
  var diag = [], links = fhAutoLinks_(s.page, m, R, s.name, diag);
  if (!links.length) {
    out.detail = 'No ' + fhLabel_(m) + ' portfolio file found on the page (it may need a rule)';
    fhLog_(R, key, s.name, '', 'INFO', '', s.page, 'auto found nothing. What the page holds: ' + diag.join(' || '));
    return out;
  }
  fhLog_(R, key, s.name, '', 'INFO', '', s.page, 'auto: ' + links.length + ' file(s): ' + links.slice(0, 5).map(function (L) { return fhDecode_(L.url).replace(/^.*\//, ''); }).join(' | '));
  var have = R.resume ? fhHave_(R, s.name, key).src : {};
  links.slice(0, FH_CFG.autoMaxFiles).forEach(function (L) {
    if (out.cut) return;
    if (have[fhSrcKey_(L.url)]) { out.had++; return; }
    if (fhOver_(R)) { out.cut = true; return; }
    var got = fhFile_(L.url, { code: '', name: '', title: L.title }, s, key, R);
    if (got.ok) { out.schemes = out.schemes.concat(got.schemes); out.had += got.had || 0; if (got.cut) out.cut = true; }
    else if (!got.missing) errors++;
  });
  if (out.cut) { out.status = 'PARTIAL'; out.detail = (out.schemes.length + out.had) + ' file(s) so far'; return out; }
  if (!out.schemes.length && !out.had) { out.status = 'ERROR'; out.detail = 'auto: ' + links.length + ' file(s) found, none could be read as a portfolio'; return out; }
  out.status = errors ? 'PARTIAL' : 'OK';
  out.detail = out.schemes.length + ' schemes (auto)' + (errors ? ', ' + errors + ' file(s) could not be read' : '');
  return out;
}

/** Links on the page(s) that name the month and look like a monthly portfolio file. */
function fhAutoLinks_(page, m, R, house, diag) {
  var out = [], seen = {};
  String(page).split(/\s+/).filter(Boolean).forEach(function (p) {
    var url = fhFill_(p, m, ''), pg = fhGetPage_(url), html = String(pg.text).replace(/\\(['"])/g, '$1');
    if (!html) { if (diag) diag.push(url + ' -> HTTP ' + pg.code); return; }
    var base = url.replace(/^POST:/, '').replace(/\?[^?]*$/, ''), cands = fhAnchors_(html, base);
    var txt = String(html).replace(/\\u002F/gi, '/').replace(/\\\//g, '/');
    if (diag) diag.push(fhPageNotes_(url, html, txt));
    (txt.match(/(?:https?:\/\/|\/)[^\s"'<>()\\,]+?\.(?:xlsx|xls|zip)(?:\?[^\s"'<>\\,]*)?(?=["'\s<>),\\]|$)/gi) || []).forEach(function (u) { cands.push({ url: fhAbs_(fhXml_(u), base), title: '', text: '' }); });
    cands.forEach(function (a) {
      var plain = a.url.replace(/[?#].*$/, ''), k = plain.toLowerCase();
      if (seen[k] || !/\.(xlsx|xls|zip)$/i.test(plain)) return;
      var t = fhDecode_(plain).replace(/^.*\//, '') + ' ' + (a.title || '') + ' ' + (a.text || '');
      if (!fhMonthHit_(t, m) || !/portfolio|holding/i.test(t) || /fortnight|half.?year|semi.?annual|overlap|risk|factsheet|fact.?sheet|expense|dashboard|abridged|annual|trustee|summary|\bter\b|\bnav\b|dividend|idcw|yield|performance|stress|liquidity/i.test(t)) return;
      seen[k] = 1;
      out.push({ url: a.url, code: '', title: fhCleanTitle_(a.title || a.text || '') });
    });
  });
  return out;
}

/** A short note of what a page holds, for writing a rule without opening the site: title, file links, data addresses. */
function fhPageNotes_(url, html, txt) {
  var uniq = function (a) { var o = [], k = {}; a.forEach(function (x) { if (!k[x]) { k[x] = 1; o.push(x); } }); return o; };
  var title = fhXml_((String(html).match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '').replace(/\s+/g, ' ').trim().slice(0, 60);
  var files = uniq(txt.match(/[^\s"'<>()\\,]+?\.(?:xlsx|xls|zip|pdf)(?=["'\s<>),\\?#]|$)/gi) || []);
  var data = uniq((txt.match(/(?:https?:\/\/|["'(]\/)[^\s"'<>()\\,]*?(?:ajax|\/api\/|json|getfile|download|portfolio|disclosure)[^\s"'<>()\\,]*/gi) || [])
    .map(function (u) { return u.replace(/^["'(]/, ''); }).filter(function (u) { return !/\.(css|js|png|jpe?g|svg|gif|woff2?)(\?|$)/i.test(u); }));
  return url.slice(0, 110) + ' | ' + html.length + ' chars | "' + title + '" | ' + files.length + ' files, e.g. ' +
    files.slice(0, 4).map(function (f) { return fhDecode_(f).replace(/^.*\//, '').slice(0, 50); }).join(', ') + ' | data: ' + data.slice(0, 6).map(function (u) { return u.slice(0, 90); }).join(' ');
}

/** Does the text name this month (October 2026, Oct-26, 31-10-2026, 2026-10-31, 31102026...)? */
function fhMonthHit_(t, m) {
  var mon = FH_MONTHS[m.m - 1].slice(0, 3), y4 = String(m.y), y2 = y4.slice(2), mm = ('0' + m.m).slice(-2), dd = new Date(m.y, m.m, 0).getDate();
  var res = [
    new RegExp(mon + '[a-z]*\\.?[\\s_.,\'-]*(' + y4 + '|' + y2 + ')(?!\\d)', 'i'),
    new RegExp('(^|\\D)' + y4 + '[\\s_.-]*' + mon + '[a-z]*', 'i'),
    new RegExp('(^|\\D)' + dd + '(st|th)?[\\s_.-]?(' + mm + '|' + m.m + ')[\\s_.-]?(' + y4 + '|' + y2 + ')(?!\\d)'),
    new RegExp('(^|\\D)' + y4 + '[\\s_.-]?' + mm + '[\\s_.-]?' + dd + '(?!\\d)'),
    // the month end written between the month and the year: "Oct 31, 2026" (JM). Only the month's last day, so a
    // fortnightly file of the same month ("October 15, 2026") still does not count as the monthly one.
    new RegExp(mon + '[a-z]*\\.?[\\s_.,\'-]*' + dd + '(st|nd|rd|th)?[\\s_.,\'-]*(' + y4 + '|' + y2 + ')(?!\\d)', 'i')
  ];
  return res.some(function (re) { return re.test(t); });
}

/** One file: download, then every sheet with a holdings table becomes a scheme (a per-scheme file keeps its first one). */
function fhFile_(url, k, s, key, R) {
  var d = fhDownload_(url);
  if (d.missing) return { missing: true, ok: false };
  if (!d.ok) { fhLog_(R, key, s.name, k.code, 'ERROR', d.http, url, d.detail || 'download failed'); return { ok: false }; }
  return fhFileBlob_(d.blob, d.kind, d.url, s, key, R, k, d.http);
}

/** The same, for a file that is already in hand (a download, or one dropped in the inbox folder). */
function fhFileBlob_(blob, kind, name, s, key, R, k, http) {
  k = k || { code: '', name: '' };
  try {
    var schemes = [], other = '';
    var have = R.resume ? fhHave_(R, s.name, key).src : null;
    var read = fhBooks_(blob, kind, name, 0, R, have ? function (n) { return !!have[fhSrcKey_(name + '#' + n)]; } : null, function (bk) {
      var found = [];
      bk.sheets.forEach(function (sh) {
        var blocks = fhBlocks_(sh.rows), named = 0;
        blocks.forEach(function (rows) {
          var p = fhParseSheet_(rows);   // a table of zeros (a segregated portfolio written down to nil) is skipped
          if (!p || !p.rows.some(function (h) { return h.w; })) return;
          if (k.asOn && p.asOn && p.asOn !== key) { other = p.asOn; return; }   // a link that names no month: the file says which month it is for
          if (blocks.length > 1 && !p.name && named) return;   // a further table with no scheme named above it (a list of defaults, say) is not a scheme
          if (p.name) named++;
          found.push([blocks.length > 1 ? { name: p.name || sh.name } : sh, p]);
        });
      });
      found.forEach(function (x) {   // without a code, a scheme is its sheet's name, or the file's name when the file has one scheme
        var code = k.code || (found.length === 1 ? fhFileCode_(bk.file || name, fhParseKey_(key)) : fhCleanCode_(x[0].name));
        var pin = k.name ? null : fhFindCode_(s.codes || [], code);   // "YO27=<the name AMFI uses>" in the Codes cell
        schemes.push({ code: code, codeName: k.name || (pin && pin.name) || '', pinName: fhPinName_(s.name, code, x[1].name), fileName: x[1].name, linkTitle: k.title || '', rows: x[1].rows,
          url: bk.file && bk.file !== name ? name + '#' + bk.file : name });   // a workbook inside a zip: "<zip>#<its name>"
        R.rows = (R.rows || 0) + x[1].rows.length;
      });
    });
    if (k.code && schemes.length > 1) schemes = schemes.slice(0, 1);
    if (!schemes.length) {
      if (read.had || read.cut) return { ok: true, schemes: [], had: read.had, cut: read.cut };
      if (other) return { ok: false, missing: true, other: other };
      fhLog_(R, key, s.name, k.code, 'ERROR', http || '', name, 'No holdings table found (needs ISIN and "% to net assets" columns)');
      return { ok: false };
    }
    return { ok: true, schemes: schemes, had: read.had, cut: read.cut };
  } catch (e) {
    fhLog_(R, key, s.name, k.code, 'ERROR', http || '', name, 'Could not read the file: ' + e.message);
    return { ok: false };
  }
}

/** Classify, scale, total and match one scheme. A scheme whose total is far from 100% is not saved (bad = reason). */
function fhFinishScheme_(s, sc, month, mf, mcap, R) {
  var hs = sc.rows;
  hs.forEach(function (h) { h.asset = fhAsset_(h); });
  var sum = 0, dsum = 0;
  hs.forEach(function (h) { if (h.asset !== 'Derivative') sum += Math.abs(h.w); else dsum += Math.abs(h.w); });
  // Weights given as fractions (0.0812 = 8.12%). The futures are scaled with them unless they are in percent already, as in
  // Groww's arbitrage fund (stocks 0.0742, their futures -7.4525).
  if (sum > 0 && sum < 2.5) hs.forEach(function (h) { if (h.asset !== 'Derivative' || dsum < 2.5) h.w = h.w * 100; });
  fhHedge_(hs);
  sc.b = fhBreakdown_(hs, mcap);
  // The scheme's name: the one in the Codes cell, else the one pinned in FH_PINS, else the sheet's own, else the download link's, else the code.
  // The code is also the last name tried for a fund when it is a name itself: Navi's sheet says "Navi Ttl Stk Mkt US Specific Eq
  // Pass FoF" while its file is named in full.
  var names = [sc.codeName, sc.pinName, sc.fileName, sc.linkTitle, fhCodeName_(sc.code)].filter(function (n, i, a) { return n && a.indexOf(n) === i; });
  sc.name = names[0] || sc.code;
  sc.alt = /segregated/i.test(names.join(' ')) ? [] : names.slice(1);   // its other names, tried by fhPlace_ when this one matches no fund
  sc.house = s.name;
  sc.id = s.name + '|' + (sc.code || sc.name);
  sc.month = month;
  sc.fundCodes = fhMatch_(mf, s.name, sc.name);
  if (sc.b.total < 90 || sc.b.total > 110) {
    sc.bad = 'Weights add up to ' + sc.b.total + '% - not saved (the file layout may be different)';
    fhLog_(R, month, s.name, sc.code || sc.name, 'ERROR', '', sc.url, sc.bad);
  }
}

/** A scheme's code when it reads like a scheme's name ("Navi Total Stock Market US Specific Equity Passive FoF", taken from the
 *  file's name), else '': a short code ("YO27"), or a file name that names no scheme ("ZARBI - Monthly Portfolio"), is not one. */
function fhCodeName_(code) {
  var t = String(code || '').replace(/\s+/g, ' ').trim();
  return /\b(fund|fof|etf|index|scheme|plan|yoja?na)\b/i.test(t) && (t.match(/[a-z]{3,}/gi) || []).length >= 3 ? t : '';
}

/** A scheme its first name did not place is tried under its other names - the sheet's own title, the download link's (a link
 *  can be titled "... 31 (XLS, 327KB)" while the sheet says it properly, as with HSBC) - but only for a fund no other scheme
 *  of the fund house has for the month: two schemes never get the same fund codes this way. */
function fhPlace_(s, res, mf, R) {
  var taken = {}, H = fhHave_(R, s.name, res.month);
  if (R.resume) Object.keys(H.codes).forEach(function (k) { taken[k] = H.codes[k]; });
  res.schemes.forEach(function (sc) { if (!sc.bad && sc.fundCodes.length) taken[sc.fundCodes.join(', ')] = sc.id; });
  res.schemes.forEach(function (sc) {
    if (sc.bad) return;
    for (var i = 0; i < sc.alt.length && !sc.fundCodes.length; i++) {
      var codes = fhMatch_(mf, s.name, sc.alt[i]), k = codes.join(', ');
      if (!codes.length || (taken[k] && taken[k] !== sc.id)) continue;
      sc.fundCodes = codes; sc.name = sc.alt[i]; taken[k] = sc.id;
    }
    if (!sc.fundCodes.length) fhLog_(R, res.month, s.name, sc.code || sc.name, 'NO_MATCH', '', sc.url, 'No MF_Data fund matches "' + sc.name + '" - saved without fund codes; to place it, put "' + (sc.code || 'code') + '=<the name AMFI uses>" in the Codes cell and run fundHoldingsRelink');
    fhLog_(R, res.month, s.name, sc.code || sc.name, 'OK', 200, sc.url, sc.name + ': ' + sc.rows.length + ' rows, equity ' + sc.b.eqIn + '% India + ' + sc.b.eqAb + '% abroad, total ' + sc.b.total + '%');
  });
}

/** Holds a fund house's result until fhFlush_ writes everything (the Sources row is updated only after its data is saved). */
function fhCollect_(s, res, done, R) {
  var good = res.schemes.filter(function (sc) { return !sc.bad; });
  var bad = res.schemes.length - good.length;
  good.forEach(function (sc) { done.schemes.push(sc); });
  var codes = null;
  if (res.newCodes.length) codes = s.codesRaw.replace(/[;\s]+$/, '') + (s.codesRaw.trim() ? '; ' : '') + res.newCodes.map(function (c) { return c.code + (c.name ? '=' + c.name : ''); }).join('; ');
  var ids = {};   // with what an earlier run of the same month already saved
  if (R.resume) Object.keys(fhHave_(R, s.name, res.month).ids).forEach(function (id) { ids[id] = 1; });
  good.forEach(function (sc) { ids[sc.id] = 1; });
  var total = Object.keys(ids).length, any = good.length || (res.had && total);
  var status;
  if (res.stuck) {
    status = 'ERROR: two runs in a row ran out of time here before reading anything new - tried again tomorrow';
    fhLog_(R, res.month, s.name, '', 'ERROR', '', '', 'Two runs in a row ran out of time in this fund house before reading anything new');
  } else if (res.cut) status = 'Part done: ' + total + ' schemes so far - the next run reads the rest';
  else if (any) status = 'OK ' + fhLabel_(fhParseKey_(res.month)) + ': ' + total + ' schemes' +
    (res.inbox ? ' (from the ' + FH_CFG.inboxName + ' folder)' : res.pasted ? ' (from the links in Notes)' : '') +
    (res.status === 'PARTIAL' || bad ? ' (' + res.detail + (bad ? ', ' + bad + ' not saved' : '') + ')' : '');
  else if (res.status === 'NOT_PUBLISHED') status = 'Waiting: ' + res.detail;
  else status = 'ERROR: ' + (res.detail || 'see the Log tab');
  // A fund house whose last month is saved keeps saying so while the next month is not out (or its site fails): the status is
  // what one looks at to see how far the job is, and "Waiting: No Nov 2026 file yet" alone reads as if October were missing.
  var kept = !any && !res.cut && !res.stuck && s.saved ? Object.keys(fhHave_(R, s.name, s.saved).ids).length : 0;
  if (kept) status = 'OK ' + fhLabel_(fhParseKey_(s.saved)) + ': ' + kept + ' schemes | ' + status;
  done.src.push({ row: s.row, src: s, last: any && !res.cut && !res.stuck ? res.month : null, status: status, codes: codes, cut: !!res.cut });
}

/* =============================== saving =============================== */

function fhFlush_(tabs, done, R) {
  if (done.schemes.length) {
    fhSaveHoldings_(tabs.holdings, done.schemes, Math.round(R.t0 / 1000));   // added at the bottom first: nothing already saved is touched if the run is stopped here
    R.ok += done.schemes.length;
  }
  // A fund house marked to be read again that has now been read to the end: what was saved from the same files before the
  // mark, and did not come out of them this time, was mis-read (a footnote as a scheme, several schemes under one name).
  var again = {}, st = R.againState;
  done.src.forEach(function (u) { var k = u.src.name.toLowerCase(); if (u.last && R.again && R.again[k]) again[k] = R.again[k]; });
  var ids = fhSaveBreakdown_(tabs.breakdown, done.schemes, again);
  if (st && Object.keys(again).length) {
    st.left = (st.left || []).filter(function (n) { return !again[String(n).toLowerCase()]; });
    PropertiesService.getScriptProperties().setProperty('FH_REREAD', JSON.stringify(st));
  }
  var now = new Date();
  done.src.forEach(function (u) {
    if (u.codes !== null) tabs.src.getRange(u.row, 4).setValue(u.codes);
    if (u.last) { tabs.src.getRange(u.row, 6).setValue(u.last); u.src.lastMonth = u.last; }
    // a fund house only part read gets no "checked" time, so the follow-up run goes straight back to it
    tabs.src.getRange(u.row, 7, 1, 2).setValues([[u.status, u.cut ? '' : now]]);
  });
  fhTidyHoldings_(tabs.holdings, ids, R);
}

/** Adds the schemes' rows at the bottom of MF_Holdings. Nothing above them is rewritten: rewriting the whole tab took longer
 *  than a run has once it passed 60,000 rows, and a run stopped in the middle of it lost every row after that point.
 *  The rows these replace are removed afterwards, by fhTidyHoldings_. "Saved" is the run that wrote the row (its start, in
 *  seconds): of two copies of a scheme's month, the one from the later run is the one to keep. */
function fhSaveHoldings_(sheet, schemes, stamp) {
  var head = FH_HEAD.holdings.length, rows = [], CH = 10000;
  schemes.forEach(function (sc) {
    sc.rows.slice().sort(function (a, b) { return (b.w || 0) - (a.w || 0); }).forEach(function (h) {
      rows.push([sc.id, sc.month, h.name, h.isin, h.ind, h.asset, fhRound_(h.w, 4), h.cap || '', h.hedged ? fhRound_(h.hedged, 4) : '', stamp]);
    });
  });
  if (!sheet.getRange(1, head).getValue()) sheet.getRange(1, head).setValue(FH_HEAD.holdings[head - 1]).setFontWeight('bold');   // a tab made before this column
  var at = sheet.getLastRow() + 1;
  for (var i = 0; i < rows.length; i += CH) {
    (function (part, row) { fhRetry_(function () { sheet.getRange(row, 1, part.length, head).setValues(part); }); })(rows.slice(i, i + CH), at + i);
  }
}

/** Removes from MF_Holdings the rows that are no longer wanted: an earlier copy of a scheme's month, months older than
 *  keepMonths, rows of a scheme MF_Breakdown does not list, and blank rows. Whole runs of rows are deleted, from the bottom
 *  up, a few at a time. What is left is found again by the next run, so this never has to finish in one go. */
function fhTidyHoldings_(sheet, ids, R) {
  var last = sheet.getLastRow(), head = FH_HEAD.holdings.length;
  if (last < 2) return;
  var keys = fhReadRows_(sheet, 2, last), stamps = fhReadRows_(sheet, 1, last, head);
  var blocks = [], cur = null, best = {}, months = {};
  keys.forEach(function (r, i) {
    var id = String(r[0] || ''), month = fhMonthStr_(r[1]), k = id ? id + '\u0001' + month : '', st = Number(stamps[i][0]) || 0;
    if (cur && cur.key === k && cur.st === st) { cur.n++; return; }
    cur = { key: k, id: id, month: month, st: st, row: i + 2, n: 1 };
    blocks.push(cur);
    if (!k) return;
    if (!best[k] || st >= best[k].st) best[k] = cur;   // the copy from the latest run; of two from the same run, the lower one
    (months[id] = months[id] || {})[month] = 1;
  });
  var keep = {}, listed = ids && Object.keys(ids).length > 0;
  Object.keys(months).forEach(function (id) {
    Object.keys(months[id]).sort().reverse().slice(0, FH_CFG.keepMonths).forEach(function (mo) { keep[id + '\u0001' + mo] = 1; });
  });
  var ranges = [];
  blocks.forEach(function (b) {
    var wanted = b.key && keep[b.key] && (!listed || ids[b.id]);
    if (wanted && best[b.key] === b) return;
    var g = ranges[ranges.length - 1];
    if (g && g.row + g.n === b.row) { g.n += b.n; g.copy = g.copy || !!wanted; } else ranges.push({ row: b.row, n: b.n, copy: !!wanted });
  });
  // At most 15 runs of rows a time, and none started late in the run: an earlier copy of rows that are wanted goes first, then
  // the biggest. They are deleted from the bottom up, so the rows above keep their numbers.
  ranges.sort(function (a, b) { return (b.copy ? 1 : 0) - (a.copy ? 1 : 0) || b.n - a.n; });
  ranges = ranges.slice(0, 15).sort(function (a, b) { return b.row - a.row; });
  for (var j = 0; j < ranges.length; j++) {
    if (Date.now() - R.t0 > 4.8 * 60 * 1000) break;
    (function (g) {
      try { fhRetry_(function () { sheet.deleteRows(g.row, g.n); }); }
      catch (e) { sheet.getRange(g.row, 1, g.n, head).clearContent(); }   // the only rows left cannot be deleted: empty them
    })(ranges[j]);
  }
}

/** One row per scheme (its latest month). Returns the scheme ids the tab now lists. Of two rows of one fund house with the
 *  same fund codes, the newer month stays (a file name that changed), and of the same month the first, when their numbers
 *  are the same (the scheme was published in two files). */
function fhSaveBreakdown_(sheet, schemes, again) {
  var head = FH_HEAD.breakdown.length, last = sheet.getLastRow();
  var rows = last > 1 ? fhReadRows_(sheet, head, last).filter(function (r) { return r[0]; }) : [];
  var at = {}, n0 = rows.length;
  rows.forEach(function (r, i) { r[4] = fhMonthStr_(r[4]); r[3] = String(r[3]); at[r[0]] = i; });
  var now = new Date();
  schemes.forEach(function (sc) {
    var b = sc.b;
    var row = [sc.id, sc.name, sc.house, sc.fundCodes.join(', '), sc.month, b.eqIn, b.eqAb, b.arb, b.debt, b.mm, b.cash, b.reit,
      b.gold, b.silver, b.units, b.other, b.large, b.mid, b.small, b.capNA, b.india, b.abroad, b.stocks, b.total, sc.url, now];
    if (at[sc.id] !== undefined && rows[at[sc.id]][4] > sc.month) return;   // never replace a newer month with an older one
    if (at[sc.id] !== undefined) rows[at[sc.id]] = row; else { at[sc.id] = rows.length; rows.push(row); }
  });
  if (again && Object.keys(again).length) {   // fund houses read again to the end (fhFlush_)
    var file = function (r) { return fhSrcKey_(r[24]).split('#')[0]; }, fresh = {};
    rows.forEach(function (r) { var a = again[String(r[2]).toLowerCase()]; if (a && fhTime_(r[25]) >= a) fresh[file(r)] = 1; });
    rows = rows.filter(function (r) { var a = again[String(r[2]).toLowerCase()]; return !a || fhTime_(r[25]) >= a || !fresh[file(r)]; });
  }
  var kept = fhOnePerFund_(rows), ids = {};
  kept.forEach(function (r) { ids[r[0]] = 1; });
  if (schemes.length || kept.length !== n0) fhWriteRows_(sheet, kept, head, last);
  return ids;
}

/** MF_Breakdown rows sorted by id, one row per fund: of two rows of one fund house with the same fund codes, the newer month
 *  stays (a file name that changed), and of the same month the first, when their splits are the same but for rounding (the
 *  scheme was published in two files). */
function fhOnePerFund_(rows) {
  rows.sort(function (a, b) { return a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0; });
  var same = {}, drop = {};
  var alike = function (a, b) { for (var c = 5; c < 24; c++) if (Math.abs((Number(a[c]) || 0) - (Number(b[c]) || 0)) > 0.05) return false; return true; };
  rows.forEach(function (r, i) {
    if (!r[3]) return;
    var k = String(r[2]).toLowerCase() + '\u0001' + r[3], list = same[k] = same[k] || [];
    for (var j = 0; j < list.length; j++) {
      var o = rows[list[j]];
      if (drop[list[j]]) continue;
      if (o[4] > r[4] || (o[4] === r[4] && alike(o, r))) { drop[i] = 1; return; }
      if (o[4] < r[4]) drop[list[j]] = 1;
    }
    list.push(i);
  });
  return rows.filter(function (r, i) { return !drop[i]; });
}

/** Rewrites rows 2.. of a tab, in chunks so a big tab doesn't time out. */
function fhWriteRows_(sheet, rows, width, last) {
  var CH = 20000;
  if (last > rows.length + 1) fhRetry_(function () { sheet.getRange(rows.length + 2, 1, last - rows.length - 1, width).clearContent(); });
  for (var i = 0; i < rows.length; i += CH) {
    var part = rows.slice(i, i + CH);
    fhRetry_(function () { sheet.getRange(2 + i, 1, part.length, width).setValues(part); });
  }
}

/** Reads rows 2..last of a tab, in chunks. */
function fhReadRows_(sheet, width, last, col) {
  var out = [], CH = 20000;
  for (var r = 2; r <= last; r += CH) {
    var n = Math.min(CH, last - r + 1);
    out = out.concat(fhRetry_(function () { return sheet.getRange(r, col || 1, n, width).getValues(); }));
  }
  return out;
}

function fhLog_(R, month, house, scheme, status, http, url, detail) {
  R.log.push([new Date(), month || '', house || '', scheme || '', status, http || '', url || '', String(detail || '').slice(0, 1000)]);
  if (status === 'ERROR' || status === 'NO_MATCH' || status === 'CHECK') R.problems.push((house ? house + (scheme ? ' / ' + scheme : '') + ': ' : '') + String(detail || status).slice(0, 300));
}

function fhWriteLog_(ss, lines) {
  if (!lines.length) return;
  var sh = ss.getSheetByName(FH_CFG.tabs.log); if (!sh) return;
  var w = FH_HEAD.log.length;
  sh.getRange(sh.getLastRow() + 1, 1, lines.length, w).setValues(lines);
  var n = sh.getLastRow() - 1;
  if (n > FH_CFG.logKeep + 500) sh.deleteRows(2, n - FH_CFG.logKeep);
}

/* =============================== tabs, fund houses, sources =============================== */

/** The holdings sheet: opened by its id (Script Properties FH_BOOK_ID), or created in the master DB's folder the first time. */
function fhBook_(master) {
  var props = PropertiesService.getScriptProperties(), id = props.getProperty('FH_BOOK_ID');
  if (id) {
    try { return fhRetry_(function () { return SpreadsheetApp.openById(id); }); }
    catch (e) { throw new Error('Could not open the holdings sheet (' + id + '): ' + e.message + '. If it was deleted, remove FH_BOOK_ID in Project Settings > Script Properties and run fundHoldingsSetup again.'); }
  }
  var book = SpreadsheetApp.create(FH_CFG.bookName);
  props.setProperty('FH_BOOK_ID', book.getId());
  try {
    var parents = DriveApp.getFileById(master.getId()).getParents();
    if (parents.hasNext()) DriveApp.getFileById(book.getId()).moveTo(parents.next());
  } catch (e2) { Logger.log('Holdings sheet left in My Drive: ' + e2.message); }
  return book;
}

/** The inbox folder (next to the holdings sheet), created the first time; null when Drive can't be reached. */
function fhInboxFolder_(book) {
  try {
    var parents = DriveApp.getFileById(book.getId()).getParents(), home = parents.hasNext() ? parents.next() : DriveApp.getRootFolder();
    var it = home.getFoldersByName(FH_CFG.inboxName);
    return it.hasNext() ? it.next() : home.createFolder(FH_CFG.inboxName);
  } catch (e) { Logger.log('Inbox folder: ' + e.message); return null; }
}

/** Every file waiting in the inbox, read once a run: [{file, name}]. */
function fhInboxList_(R) {
  if (R.inbox) return R.inbox;
  R.inbox = [];
  var folder = R.inboxFolder || (R.book ? fhInboxFolder_(R.book) : null);
  if (!folder) return R.inbox;
  R.inboxFolder = folder;
  var it = folder.getFiles();
  while (it.hasNext() && R.inbox.length < 50) { var f = it.next(); R.inbox.push({ file: f, name: f.getName() }); }
  return R.inbox;
}

/** A fund house's name as it would appear in a file name: "Bandhan Mutual Fund" -> "bandhan". */
function fhHouseKey_(name) {
  return String(name || '').toLowerCase().replace(/\b(mutual\s*fund|asset\s*management(\s*company)?|amc|investment\s*manager(s)?|india|limited|ltd|pvt|private)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, '');
}

/** A file dropped in the inbox for a fund house the job could not fetch itself. Only used when the month's own fetch
 *  did not come back OK, so an upload can never override a fund house whose site works. The file is read like any
 *  downloaded one and then moved into a "used" subfolder, so the next run doesn't read it again. */
/** A ".csv" or ".txt" dropped in the inbox folder, read once a run: every line is "<fund house>,<link>"
 *  (a line with no fund house belongs to whichever house's name appears in the link). Returns this house's links. */
function fhLinkFile_(R, house) {
  if (!R.links) {
    R.links = [];
    fhInboxList_(R).forEach(function (f) {
      if (!/\.(csv|txt)$/i.test(f.name)) return;
      var text = '';
      try { text = f.file.getBlob().getDataAsString(); } catch (e) { fhLog_(R, R.target || '', '', '', 'INFO', '', f.name, 'Links file could not be read: ' + e.message); return; }
      var n0 = R.links.length;
      text.split(/[\r\n]+/).forEach(function (line) {
        var name = '';
        fhCsvCells_(line).forEach(function (c) {
          var at = c.search(/https?:\/\//i);
          if (at < 0) { if (c) name = c; return; }   // the cell before the link holds the fund house
          var before = c.slice(0, at).replace(/["\s,;|-]+$/, '');
          (c.slice(at).match(/https?:\/\/[^\s"'<>;]+/gi) || []).forEach(function (u) {
            u = u.replace(/[.,;]+$/, '');
            R.links.push({ key: fhHouseKey_(before || name) || fhHouseKey_(fhDecode_(u)), url: u });
          });
        });
      });
      fhLog_(R, R.target || '', '', '', 'INFO', '', f.name, 'Links file read: ' + (R.links.length - n0) + ' link(s)');
    });
  }
  var hk = fhHouseKey_(house), out = hk ? R.links.filter(function (L) { return L.key.indexOf(hk) >= 0; }).map(function (L) { return L.url; }) : [];
  Object.keys(FH_LINKS).forEach(function (k) { if (fhHasWords_(house, k)) out = out.concat(FH_LINKS[k]); });   // and the ones listed in the code
  return out;
}

/** One line of a links file into cells, split on comma / semicolon / tab. A quoted cell keeps its own commas, which some
 *  fund houses put in the file name ("Monthly Portfolio - JM Small Cap Fund - Oct 31, 2026.xlsx"). */
function fhCsvCells_(line) {
  var out = [], cur = '', q = false, s = String(line || '');
  for (var i = 0; i < s.length; i++) {
    var c = s.charAt(i);
    if (q) { if (c !== '"') cur += c; else if (s.charAt(i + 1) === '"') { cur += '"'; i++; } else q = false; }
    else if (c === '"') q = true;
    else if (c === ',' || c === ';' || c === '\t') { out.push(cur.trim()); cur = ''; }
    else cur += c;
  }
  out.push(cur.trim());
  return out.filter(function (x) { return x; });
}

/** Links pasted into a fund house's Notes cell or listed in a links file in the inbox, used only when the month's own fetch did not come back OK.
 *  For a site that hides its file list, paste this month's file addresses there (any separator) and the job
 *  downloads them like any other. A link that names a different month is skipped, so last month's can stay. */
function fhPasted_(s, m, out, R) {
  var key = fhKey_(m), urls = (String(s.notes || '').match(/https?:\/\/[^\s"'<>,;]+/gi) || []).concat(fhLinkFile_(R, s.name));
  urls = urls.filter(function (u, i, a) { return /\.(xlsx|xls|zip)(\?|$)/i.test(u) && a.indexOf(u) === i; })   // a link listed twice is read once
    .filter(function (u) { return fhMonthHit_(fhDecode_(u), m) || !/(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s_.,'-]*\d{2,4}|\d{4}[\s_.-]\d{1,2}/i.test(fhDecode_(u)); });
  if (!urls.length) return out;
  var have = R.resume ? fhHave_(R, s.name, key).src : {};
  var errors = 0, before = out.schemes.length, had = 0;
  urls.forEach(function (u) {
    if (out.cut) return;
    if (have[fhSrcKey_(u)]) { had++; return; }
    if (fhOver_(R)) { out.cut = true; return; }
    // a link that names no month is read for the month the file itself states ("as on October 31, 2026"), when it states one
    var got = fhFile_(u, { code: '', name: '', asOn: !fhMonthHit_(fhDecode_(u), m) }, s, key, R);
    if (got.other) return;   // it is another month's file: not an error, and it is read when that month is tried
    if (!got.ok) { errors++; return; }
    out.schemes = out.schemes.concat(got.schemes);
    had += got.had || 0;
    if (got.cut) out.cut = true;
  });
  out.had = (out.had || 0) + had;
  var got2 = out.schemes.length - before;
  if (got2) fhLog_(R, key, s.name, '', 'INFO', '', '', 'Read ' + got2 + ' scheme(s) from ' + urls.length + ' link(s) pasted in the Notes cell');
  if (out.cut) { out.status = 'PARTIAL'; out.pasted = true; out.detail = (out.schemes.length + out.had) + ' file(s) so far'; return out; }
  if (!out.schemes.length && !out.had) { out.status = errors ? 'ERROR' : out.status; out.detail = errors ? 'None of the pasted links could be read' : out.detail; return out; }
  out.status = errors ? 'PARTIAL' : 'OK';
  out.pasted = true;
  out.detail = out.schemes.length + ' schemes from pasted links' + (errors ? ', ' + errors + ' link(s) could not be read' : '');
  return out;
}

function fhInbox_(s, m, out, R) {
  var key = fhKey_(m), hk = fhHouseKey_(s.name);
  if (!hk) return out;
  var fits = function (f) {
    if (/\.(csv|txt)$/i.test(f.name)) return false;   // a links file, read by fhLinkFile_ and left where it is
    if (fhHouseKey_(f.name).indexOf(hk) < 0) return false;
    return fhMonthHit_(f.name, m) || !/(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s_.,'-]*\d{2,4}|\d{4}[\s_.-]\d{1,2}/i.test(f.name);
  };
  var files = fhInboxList_(R).filter(fits);
  // A fund house being read again from scratch (FH_REREAD): the file it was read from the first time is in "used <month>" by now.
  if (R.again && R.again[s.name.toLowerCase()]) {
    files = files.concat(fhUsedList_(R, key).filter(function (f) { return fits(f) && !files.some(function (x) { return x.name === f.name; }); }));
  }
  if (!files.length) return out;
  var errors = 0, had = 0, before = out.schemes.length;
  files.forEach(function (f) {
    if (out.cut) return;
    if (fhOver_(R)) { out.cut = true; return; }
    var blob, kind;
    try { blob = f.file.getBlob(); kind = fhSniff_(blob.getBytes()); } catch (e) { kind = ''; }
    if (!kind) { errors++; fhLog_(R, key, s.name, '', 'ERROR', '', f.name, 'Inbox file is not a workbook or zip (a PDF cannot be read)'); return; }
    var got = fhFileBlob_(blob, kind, f.name, s, key, R, { code: '', name: '', asOn: !fhMonthHit_(f.name, m) });
    if (got.other) return;   // a file that names no month and is for another one: left where it is for that month
    if (!got.ok) { errors++; return; }
    out.schemes = out.schemes.concat(got.schemes);
    had += got.had || 0;
    fhLog_(R, key, s.name, '', 'INFO', '', f.name, 'Read from the ' + FH_CFG.inboxName + ' folder: ' + got.schemes.length + ' scheme(s)' +
      (got.had ? ', ' + got.had + ' saved before' : '') + (got.cut ? ' - out of time, the next run reads the rest of this file' : ''));
    // A zip of many workbooks read only in part stays in the folder: the next run skips the workbooks already saved.
    if (got.cut) { out.cut = true; return; }
    try { if (R.inboxFolder && !f.used) f.file.moveTo(fhInboxUsed_(R.inboxFolder, key)); } catch (e2) { Logger.log('Inbox move: ' + e2.message); }
  });
  out.had = (out.had || 0) + had;
  if (out.schemes.length === before && !had) return out;
  out.month = key;
  out.inbox = true;
  out.status = out.cut || errors ? 'PARTIAL' : 'OK';
  out.detail = (out.schemes.length + out.had) + ' schemes (from the ' + FH_CFG.inboxName + ' folder)' + (errors ? ', ' + errors + ' file(s) could not be read' : '');
  return out;
}

/** The "used <month>" subfolder of the inbox, created when missing. */
function fhInboxUsed_(folder, key) {
  var name = 'used ' + key, it = folder.getFoldersByName(name);
  return it.hasNext() ? it.next() : folder.createFolder(name);
}

/** The files already read for a month, in the inbox's "used <month>" folder: [{file, name, used}]. Listed once a run. */
function fhUsedList_(R, key) {
  R.usedFiles = R.usedFiles || {};
  if (R.usedFiles[key]) return R.usedFiles[key];
  var out = R.usedFiles[key] = [];
  try {
    var folder = R.inboxFolder || (R.book ? fhInboxFolder_(R.book) : null), it = folder ? folder.getFoldersByName('used ' + key) : null;
    if (folder) R.inboxFolder = folder;
    var files = it && it.hasNext() ? it.next().getFiles() : null;
    while (files && files.hasNext() && out.length < 50) { var f = files.next(); out.push({ file: f, name: f.getName(), used: true }); }
  } catch (e) { Logger.log('Used folder: ' + e.message); }
  return out;
}

/** The five tabs of the holdings sheet, created when missing; a tab without its header row gets it. */
function fhTabs_(book) {
  var t = FH_CFG.tabs, out = {}, all = book.getSheets();
  var blank = all.length === 1 && !book.getSheetByName(t.src) && all[0].getLastRow() === 0 ? all[0] : null;   // a new file's empty Sheet1
  [['src', t.src, [6]], ['breakdown', t.breakdown, [4, 5]], ['holdings', t.holdings, [2, 4]], ['mcap', t.mcap, [1]], ['log', t.log, [2]]].forEach(function (x) {
    var sh = book.getSheetByName(x[1]);
    if (!sh && blank && x[0] === 'src') sh = blank.setName(x[1]);
    if (!sh) sh = book.insertSheet(x[1], book.getNumSheets());
    if (sh.getLastRow() === 0) {
      var head = FH_HEAD[x[0]];
      sh.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight('bold');
      sh.setFrozenRows(1);
      x[2].forEach(function (c) { sh.getRange(1, c, sh.getMaxRows(), 1).setNumberFormat('@'); });   // months and codes stay text
    }
    out[x[0]] = sh;
  });
  return out;
}

/** Adds a row for every fund house in MF_Data that isn't in the Sources tab yet, and fills in a known rule (FH_SEED) on a row
 *  that has no URL format yet. Returns the names added (.first = the tab was empty). */
function fhSyncFundHouses_(sheet, mf) {
  var last = sheet.getLastRow();
  var have = {};
  if (last > 1) sheet.getRange(2, 1, last - 1, 5).getValues().forEach(function (r, i) {
    if (!r[0]) return;
    have[String(r[0]).trim().toLowerCase()] = 1;
    var fmt = String(r[2] || '').trim(), auto = /^auto$/i.test(fmt);
    var seed = fhSeedFor_(String(r[0]));
    if (fmt && !auto && !fhStale_(seed, fmt)) return;   // a rule of its own (tested, or edited by you): never changed
    var page = (seed && seed.page) || (fhStale_(seed, fmt) ? '' : String(r[4] || '')) || fhAmfiPage_(String(r[0]));
    if (seed) sheet.getRange(i + 2, 2, 1, 4).setValues([[true, seed.format, seed.codes || '', page]]);
    else if (!fmt && page) sheet.getRange(i + 2, 2, 1, 4).setValues([[true, 'auto', '', page]]);
    else return;
    sheet.getRange(i + 2, 7, 1, 2).setValues([[seed ? 'Ready' : 'Auto: will look for files on the page', '']]);   // no "checked" time: the next run tries it
  });
  var add = [], names = [];
  Object.keys(mf.houses).sort().forEach(function (house) {
    if (have[house.toLowerCase()]) return;
    var seed = fhSeedFor_(house), page = (seed && seed.page) || fhAmfiPage_(house);
    add.push([house, !!(seed || page), seed ? seed.format : page ? 'auto' : '', seed ? seed.codes || '' : '', page, '',
      seed ? 'Ready' : page ? 'Auto: will look for files on the page' : 'Needs a rule (no disclosure page known)', '', '']);
    names.push(house);
  });
  if (add.length) {
    sheet.getRange(last + 1, 1, add.length, FH_HEAD.src.length).setValues(add);
    sheet.getRange(last + 1, 2, add.length, 1).insertCheckboxes();
  }
  names.first = last < 2;
  return names;
}

/** True when the row still holds a rule of ours that we have since replaced, so the new one may overwrite it. */
function fhStale_(seed, fmt) {
  return !!(seed && seed.replaces && fmt && seed.replaces.test(fmt));
}

function fhSeedFor_(house) {
  var seed = null;
  FH_SEED.forEach(function (x) { if (fhHasWords_(house, x.key)) seed = x; });
  return seed;
}

function fhAmfiPage_(house) {
  var best = null;
  FH_AMFI_PAGES.forEach(function (p) { if (fhHasWords_(house, p[0]) && (!best || p[0].length > best[0].length)) best = p; });
  return best ? best[1] : '';
}

function fhHasWords_(text, words) {
  return new RegExp('(^|[^a-z0-9])' + fhEsc_(words.toLowerCase()) + '($|[^a-z0-9])').test(String(text).toLowerCase());
}

function fhReadSources_(sheet) {
  var last = sheet.getLastRow(), out = [];
  if (last < 2) return out;
  sheet.getRange(2, 1, last - 1, FH_HEAD.src.length).getValues().forEach(function (r, i) {
    if (!r[0]) return;
    var en = r[1] === true || /^(true|yes|y|1|on)$/i.test(String(r[1]).trim());
    var codesRaw = String(r[3] || '');
    out.push({ row: i + 2, name: String(r[0]).trim(), enabled: en, format: String(r[2] || '').trim(), codesRaw: codesRaw,
      codes: fhParseCodes_(codesRaw), page: String(r[4] || '').trim(), lastMonth: fhMonthStr_(r[5]), saved: fhMonthStr_(r[5]), notes: String(r[8] || ''),
      checked: Object.prototype.toString.call(r[7]) === '[object Date]' ? r[7].getTime() : 0 });
  });
  return out;
}

/** "PPFCF=Parag Parikh Flexi Cap Fund; PPLF" -> [{code:'PPFCF', name:'Parag Parikh Flexi Cap Fund'}, {code:'PPLF', name:''}] */
function fhParseCodes_(raw) {
  return String(raw || '').split(/[;\n]+/).map(function (p) {
    var i = p.indexOf('=');
    return { code: (i < 0 ? p : p.slice(0, i)).trim(), name: i < 0 ? '' : p.slice(i + 1).trim() };
  }).filter(function (c) { return c.code; });
}

function fhFindCode_(list, code) {
  for (var i = 0; i < list.length; i++) if (String(list[i].code).toLowerCase() === String(code).toLowerCase()) return list[i];
  return null;
}

/** MF_Data -> { byHouse: {house lower: [{code, norm}]}, houses: {name: 1} }. SIFs (codes from 900000000) are left out. */
function fhReadMfData_(ss) {
  var out = { byHouse: {}, houses: {} };
  var rows = fhRetry_(function () {
    var sh = ss.getSheetByName(FH_CFG.mfSheet), n = sh ? sh.getLastRow() : 0;
    return n < 2 ? [] : sh.getRange(2, 1, n - 1, 6).getValues();
  });
  rows.forEach(function (r) {
    var code = Number(r[0]), name = String(r[1] || ''), house = String(r[5] || '').trim();
    if (!code || code >= 900000000 || !name || !house) return;
    var k = house.toLowerCase();
    (out.byHouse[k] = out.byHouse[k] || []).push({ code: String(code), norm: fhNorm_(name), name: name, nav: r[4] });
    out.houses[house] = 1;
  });
  return out;
}

/* =============================== market cap list (AMFI) =============================== */

/** Once a month: if AMFI has posted a newer large / mid / small list, replace MF_MarketCap with it. */
function fhMcapCheck_(sheet, R, target) {
  var props = PropertiesService.getScriptProperties();
  var have = sheet.getLastRow() > 1;
  if (have && !R.manual && props.getProperty('FH_MCAP_CHECKED') === fhKey_(target)) return;
  props.setProperty('FH_MCAP_CHECKED', fhKey_(target));
  var url = fhMcapLatestUrl_();
  if (!url) { if (have) return; url = FH_CFG.mcapFallback; }
  if (have && url === props.getProperty('FH_MCAP_URL')) return;
  var d = fhDownload_(url);
  if (!d.ok) { fhLog_(R, '', 'AMFI', 'Market cap list', 'ERROR', d.http, url, 'Download failed' + (d.detail ? ': ' + d.detail : '')); return; }
  var list = null;
  try {
    fhBooks_(d.blob, d.kind, url, 0).forEach(function (bk) { bk.sheets.forEach(function (sh) { if (!list) list = fhParseMcap_(sh.rows); }); });
  } catch (e) { fhLog_(R, '', 'AMFI', 'Market cap list', 'ERROR', d.http, url, 'Could not read the file: ' + e.message); return; }
  if (!list || list.length < 1000) { fhLog_(R, '', 'AMFI', 'Market cap list', 'ERROR', d.http, url, 'List not recognised (' + (list ? list.length : 0) + ' rows) - kept the old one'); return; }
  var label = fhMcapLabel_(url);
  var rows = list.map(function (x) { return [x.isin, x.name, x.cap, x.rank, label]; });
  var last = sheet.getLastRow();
  fhWriteRows_(sheet, rows, FH_HEAD.mcap.length, last);
  props.setProperty('FH_MCAP_URL', url);
  var n = { Large: 0, Mid: 0, Small: 0 };
  list.forEach(function (x) { n[x.cap]++; });
  fhLog_(R, '', 'AMFI', 'Market cap list', 'OK', 200, url, list.length + ' stocks (' + n.Large + ' large, ' + n.Mid + ' mid, ' + n.Small + ' small), ' + label);
}

/** The newest list's .xlsx link on AMFI's page, by the half-year end in its file name ('' when the page can't be read). */
function fhMcapLatestUrl_() {
  var html = fhGetText_(FH_CFG.mcapPage);
  if (!html) return '';
  var best = '', bestKey = '', first = '';
  fhAnchors_(html, FH_CFG.mcapPage).forEach(function (a) {
    var u = fhDecode_(a.url);
    if (!/\.xlsx(\?|#|$)/i.test(u) || !/market\s*_?capitali[sz]ation|marketcap/i.test(u)) return;
    if (!first) first = a.url;
    var k = fhMcapPeriod_(u);
    if (k > bestKey) { bestKey = k; best = a.url; }
  });
  return best || first;
}

/** 'YYYY-06' / 'YYYY-12' from a list's file name, '' when it has none. */
function fhMcapPeriod_(u) {
  u = fhDecode_(u);
  var m = u.match(/(30|31)[\s_-]*(jun|june|dec|december)[a-z]*[\s_-]*(20\d\d)/i);
  if (m) return m[3] + (/^jun/i.test(m[2]) ? '-06' : '-12');
  m = u.match(/(jan|jul)[a-z]*\s*-\s*(jun|dec)[a-z]*\s*(20\d\d)/i);
  if (m) return m[3] + (/^jun/i.test(m[2]) ? '-06' : '-12');
  return '';
}

function fhMcapLabel_(url) {
  var p = fhMcapPeriod_(url);
  return p ? (p.slice(5) === '06' ? 'Jan-Jun ' : 'Jul-Dec ') + p.slice(0, 4) : fhDecode_(url).replace(/^.*\//, '');
}

/** AMFI's sheet -> [{isin, name, cap: Large|Mid|Small, rank}] or null when the layout isn't recognised. */
function fhParseMcap_(rows) {
  for (var r = 0; r < Math.min(rows.length, 20); r++) {
    var row = rows[r] || [], cI = -1, cC = -1, cN = -1, cR = -1;
    for (var c = 0; c < row.length; c++) {
      var t = fhStr_(row[c]).toLowerCase();
      if (!t) continue;
      if (cI < 0 && /\bisin\b/.test(t)) cI = c;
      else if (cC < 0 && /categori/.test(t)) cC = c;
      else if (cR < 0 && /^(sr|s)\.?\s*no|^rank/.test(t)) cR = c;
      else if (cN < 0 && /company|name/.test(t)) cN = c;
    }
    if (cI < 0 || cC < 0) continue;
    var out = [];
    for (var i = r + 1; i < rows.length; i++) {
      var x = rows[i] || [], isin = fhStr_(x[cI]).toUpperCase().replace(/\s+/g, ''), cat = fhStr_(x[cC]).toLowerCase();
      if (!/^IN[A-Z0-9]{9}\d$/.test(isin)) continue;
      var cap = /large/.test(cat) ? 'Large' : /mid/.test(cat) ? 'Mid' : /small/.test(cat) ? 'Small' : '';
      if (!cap) continue;
      out.push({ isin: isin, name: cN >= 0 ? fhStr_(x[cN]) : '', cap: cap, rank: cR >= 0 ? fhNum_(x[cR]) || '' : '' });
    }
    return out;
  }
  return null;
}

function fhMcapMap_(sheet) {
  var map = {}, last = sheet.getLastRow();
  if (last < 2) return map;
  sheet.getRange(2, 1, last - 1, 3).getValues().forEach(function (r) { if (r[0]) map[String(r[0]).trim()] = r[2]; });
  return map;
}

/* =============================== fetching =============================== */

/** { ok, missing, http, url, blob, kind: 'zip' | 'xls' }. A 404 (or a web page instead of a file) also tries .xls <-> .xlsx. */
function fhDownload_(url) {
  var tries = [url], alt = fhAltExt_(url);
  if (alt) tries.push(alt);
  var last = { ok: false, missing: true, http: '', url: url };
  for (var i = 0; i < tries.length; i++) {
    var res;
    try { res = UrlFetchApp.fetch(fhSafeUrl_(tries[i]), { muteHttpExceptions: true, followRedirects: true, headers: { 'User-Agent': FH_UA } }); }
    catch (e) { return { ok: false, missing: false, http: '', url: tries[i], detail: 'Fetch failed: ' + e.message }; }
    var code = res.getResponseCode();
    if (code === 200) {
      var blob = res.getBlob(), kind = fhSniff_(blob.getBytes());
      if (kind) return { ok: true, missing: false, http: 200, url: tries[i], blob: blob, kind: kind };
      last = { ok: false, missing: true, http: 200, url: tries[i], detail: 'A web page came back instead of a file' };
      continue;
    }
    if (code === 404 || code === 410 || code === 403) { last = { ok: false, missing: true, http: code, url: tries[i] }; continue; }
    return { ok: false, missing: false, http: code, url: tries[i], detail: 'HTTP ' + code };
  }
  return last;
}

function fhAltExt_(url) {
  var m = String(url).match(/^([^?#]*?)\.(xlsx|xls)([?#].*)?$/i);
  if (!m) return '';
  return m[1] + (m[2].toLowerCase() === 'xlsx' ? '.xls' : '.xlsx') + (m[3] || '');
}

function fhSniff_(b) {
  if (!b || b.length < 4) return '';
  var x = function (i) { return b[i] & 255; };
  if (x(0) === 0x50 && x(1) === 0x4B && x(2) === 3 && x(3) === 4) return 'zip';
  if (x(0) === 0xD0 && x(1) === 0xCF && x(2) === 0x11 && x(3) === 0xE0) return 'xls';
  return '';
}

function fhGetText_(url) { return fhGetPage_(url).text; }

/** { code, text } of a page ("POST:<url>?<form>" posts the form); text is '' unless the code is 200. */
function fhGetPage_(url) {
  if (FH_PAGES[url]) return FH_PAGES[url];   // a page already read in this run (the month before is looked for on the same page)
  try {
    var opt = { muteHttpExceptions: true, followRedirects: true, headers: { 'User-Agent': FH_UA } }, m = String(url).match(/^POST:(?:(.*)\?(.*)|(.*))$/), key = url;
    if (m) {
      url = m[1] || m[3]; opt.method = 'post'; opt.payload = m[2] || ''; opt.headers['X-Requested-With'] = 'XMLHttpRequest';
      if (/^\{/.test(opt.payload)) { opt.payload = decodeURIComponent(opt.payload); opt.contentType = 'application/json; charset=utf-8'; }   // POST:<url>?{json}
      else opt.contentType = 'application/x-www-form-urlencoded; charset=UTF-8';
    }
    var res = UrlFetchApp.fetch(fhSafeUrl_(url), opt), code = res.getResponseCode();
    var out = { code: code, text: code === 200 ? res.getContentText() : '' };
    if (out.text) FH_PAGES[key] = out;
    return out;
  } catch (e) { return { code: 'failed: ' + e.message, text: '' }; }
}

/** Spaces and other unsafe characters in a link (some sites have them in file names) encoded for UrlFetchApp. */
function fhSafeUrl_(url) {
  return /[\s"<>|^`{}]/.test(url) ? encodeURI(fhDecode_(url)) : url;
}

/** This month's file links on a fund house's page(s) that fit its URL format: [{url, code, title}]. */
function fhPageLinks_(page, format, m, R, house, diag) {
  var out = [], seen = {}, base = '', near = false, eom = false, host = '';
  String(page).split(/\s+/).filter(Boolean).filter(function (p) {
    if (/^HOST:/i.test(p)) { host = p.slice(5).replace(/\/+$/, ''); return false; }   // the list still names an old file server (Aditya Birla): serve from this one
    var nm = p.match(/^NEAR(?::(\d{1,4}))?$/i);   // the month is beside the link, not in it (Invesco's "OctUrl"); NEAR:200 looks further back
    if (nm) { near = Number(nm[1] || 40); return false; }
    if (/^EOM:?$/i.test(p)) { eom = true; return false; }     // {DD} is the month's last day only, not any day (Bandhan: monthly 31, fortnightly 15)
    if (!/^BASE:/i.test(p)) return true;
    base = p.slice(5);   // "BASE:<prefix>": the page's own links are served under this prefix (Franklin: /download + the link)
    return false;
  }).forEach(function (p) {
    var url = fhFill_(p, m, ''), pg = fhGetPage_(url), html = pg.text;
    if (!html) { fhLog_(R, fhKey_(m), house, '', 'INFO', pg.code === 200 ? '' : String(pg.code).slice(0, 60), url, 'Disclosure page could not be read (' + (pg.code === 200 ? 'it came back empty' : 'HTTP ' + String(pg.code).slice(0, 80)) + ')'); if (diag) diag.push(url.slice(0, 110) + ' -> HTTP ' + pg.code); return; }
    if (diag) diag.push(fhPageNotes_(url, html, String(html).replace(/\\u002F/gi, '/').replace(/\\\//g, '/')));
    fhLinksIn_(html, url.replace(/^POST:/, ''), format, m, base, near, eom).forEach(function (L) {
      if (host) L.url = L.url.replace(/^https?:\/\/[^\/]+/i, host);
      var b = L.url.replace(/[?#].*$/, ''), k = (/\.(xlsx|xls|zip)$/i.test(b) ? b : L.url).toLowerCase();   // NJ: the name is in the query, so it must stay in the key
      if (!seen[k]) { seen[k] = 1; out.push(L); }
    });
  });
  return out;
}

function fhLinksIn_(html, page, format, m, base, near, eom) {
  html = String(html).replace(/\\(['"])/g, '$1');   // HTML inside a JavaScript string: <a href=\'...\'>
  var res = String(format).split(/\s+\|\s+/).map(function (f) { return fhFormatRegex_(f, m, eom); });   // "A | B": a house with two file names (Samco)
  var out = [], seen = {}, cands = fhAnchors_(html, page), back = typeof near === 'number' && near > 0 ? near : 40;
  var txt = String(html).replace(/\\u002F/gi, '/').replace(/\\\//g, '/');   // links inside JSON or scripts
  var fre = /(?:https?:\/\/|\/)[^\s"'<>()\\,]+?\.(?:xlsx|xls|zip)(?:\?[^\s"'<>\\,]*)?(?=["'\s<>),\\]|$)/gi, fm;
  while ((fm = fre.exec(txt))) cands.push({ url: fhAbs_(fhXml_(fm[0]), page), title: '', text: '', before: txt.slice(Math.max(0, fm.index - back), fm.index) });
  var qre = /["']((?:https?:\/\/|\/)[^"'<>]+?\.(?:xlsx|xls|zip)(?:\?[^"'<>]*)?)["']/gi, qm;   // a link with spaces in its name, inside quotes (PGIM)
  while ((qm = qre.exec(txt))) cands.push({ url: fhAbs_(fhXml_(qm[1]), page), title: '', text: '', before: txt.slice(Math.max(0, qm.index - back), qm.index) });
  if (base) {   // with "BASE:", a quoted path with no slash in front is served under that prefix too (Choice: "portfolio-reports/...xlsx")
    var rre = /["']([A-Za-z0-9][^"'<>:]*?\.(?:xlsx|xls|zip))["']/gi, rm;
    while ((rm = rre.exec(txt))) cands.push({ url: base.replace(/\/+$/, '') + '/' + fhXml_(rm[1]), title: '', text: '', before: txt.slice(Math.max(0, rm.index - back), rm.index), based: true });
  }
  if (base) cands.forEach(function (a) { if (!a.based) a.url = fhRebase_(a.url, page, base); });
  cands.forEach(function (a) {
    var bare = a.url.replace(/[?#].*$/, '');
    var plain = /\.(xlsx|xls|zip)$/i.test(bare) ? bare : a.url;   // NJ keeps the file name in the query: viewfile.php?file=...xlsx
    var mm = null;
    for (var r = 0; r < res.length && !mm; r++) mm = res[r].exec(fhDecode_(plain)) || res[r].exec(plain);
    if (!mm) return;
    if (near && !fhNearMonth_(a, m)) return;
    var code = mm[1] || '', k = code.toLowerCase() + '|' + plain.toLowerCase();
    if (seen[k]) return;
    seen[k] = 1;
    out.push({ url: a.url, code: code, title: fhCleanTitle_(a.title || a.text || '') });
  });
  return out;
}

/** "NEAR" on the disclosure page: the month must be named in the link's text or title, or in the few characters
 *  right before it in the page's source ("OctUrl": "https://..."). A year beside it must be the right one. */
function fhNearMonth_(a, m) {
  var t = (a.title || '') + ' ' + (a.text || '') + ' ' + (a.before || ''), mm = ('0' + m.m).slice(-2);
  var dated = new RegExp('[.\\-/]' + mm + '[.\\-/]' + m.y + '\\b|\\b' + m.y + '[.\\-/]' + mm + '\\b').test(t);   // "as on 31.10.2026" (Trust)
  if (dated) return true;
  if (!new RegExp('\\b' + FH_MONTHS[m.m - 1].slice(0, 3), 'i').test(t)) return false;
  var years = t.match(/\b20\d\d\b/g);
  return !years || years.indexOf(String(m.y)) >= 0;
}

/** A link's text as a scheme name: "IN – Canara Robeco Infrastructure Fund – October -2026" -> "Canara Robeco Infrastructure Fund" */
function fhCleanTitle_(t, lead) {
  return String(t || '').replace(/[\u200B-\u200D\uFEFF]/g, '').replace(/\s+/g, ' ')
    .replace(/[\s\u2013\u2014,:-]*\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?[\s\u2013\u2014,'-]*\d{2,4}\b/gi, '')
    .replace(lead ? /^$/ : /^[A-Z0-9]{1,8}\s*[\u2013\u2014-]\s+/, '').replace(/^(download|view)$/i, '').replace(/^[\s\u2013\u2014-]+|[\s\u2013\u2014-]+$/g, '').trim();
}

/** The URL format as a regex for one month: {CODE} is captured, {*} is any text, {DD} any day, a month name may be short
 *  or long (Jul / July, Sep / Sept), and the extension may be .xls / .xlsx / .zip. */
function fhFormatRegex_(format, m, eom) {
  var path = String(format).replace(/^https?:\/\/[^\/]+/i, ''), src = '', code = false, mon = FH_MONTHS[m.m - 1].slice(0, 3);
  path.split(/(\{[A-Za-z*]+\d?\})/).forEach(function (p) {
    var ph = p.match(/^\{([A-Za-z*]+\d?)\}$/);
    if (!ph) { src += fhEsc_(p); return; }
    var k = ph[1];
    if (k === 'CODE') { src += code ? '[^/"\'<>\\s]+?' : '([A-Za-z0-9][^/"\'<>\\s]*?)'; code = true; return; }
    if (k === '*') { src += '[^"\'<>]*?'; return; }
    if ((k === 'DD' || k === 'D') && eom) { src += fhEsc_(fhFill_(p, m, '')); return; }   // "EOM": the month's last day only
    if (k === 'DD' || k === 'D') { src += '\\d{1,2}'; return; }
    if (k === 'Dth') { src += '\\d{1,2}(?:st|nd|rd|th)'; return; }
    if (/^(month|mon|mon4)$/i.test(k)) { src += mon + '[a-z]*'; return; }
    src += fhEsc_(fhFill_(p, m, ''));
  });
  src = src.replace(/\\\.xlsx?$/i, '\\.(?:xlsx|xls|zip)');
  return new RegExp('^https?://[^/]+' + src + '$', 'i');
}

function fhAnchors_(html, base) {
  var out = [], re = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi, m;
  while ((m = re.exec(html))) {
    var href = fhAttr_(m[1], 'href');
    if (!href || /^(#|javascript:|mailto:)/i.test(href)) continue;
    out.push({ url: fhAbs_(fhXml_(href).trim(), base), title: fhXml_(fhAttr_(m[1], 'title')), text: fhXml_(m[2].replace(/<[^>]+>/g, ' ')).trim() });
  }
  return out;
}

/** "BASE:<prefix>" on the disclosure page: a link of the page's own site is served under that prefix instead. */
function fhRebase_(url, page, base) {
  var o = String(page).match(/^https?:\/\/[^\/]+/i);
  return o && url.indexOf(o[0] + '/') === 0 ? base.replace(/\/+$/, '') + url.slice(o[0].length) : url;
}

function fhAbs_(href, base) {
  if (/^https?:\/\//i.test(href)) return href;
  var b = String(base).match(/^(https?:)\/\/([^\/?#]+)([^?#]*)/i);
  if (!b) return href;
  if (href.indexOf('//') === 0) return b[1] + href;
  if (href.charAt(0) === '/') return b[1] + '//' + b[2] + href;
  return b[1] + '//' + b[2] + b[3].replace(/[^\/]*$/, '') + href;
}

/* =============================== reading files =============================== */

/** A downloaded file -> [{file, sheets: [{name, rows}]}]. A zip that isn't a workbook is read as a bundle of workbooks. */
function fhBooks_(blob, kind, name, depth, R, skip, each) {
  var out = [], give = function (b) { if (each) each(b); else out.push(b); };
  out.had = 0; out.cut = false;
  if (kind === 'xls') { give({ file: name, sheets: fhReadXls_(blob) }); return out; }
  var parts = Utilities.unzip(blob.setContentType('application/zip')), files = {};
  parts.forEach(function (p) { files[p.getName()] = p; });
  if (files['xl/workbook.xml']) {
    var read = function (n) { return files[n] ? files[n].getDataAsString('UTF-8') : null; };
    give({ file: name, sheets: fhXlsxSheets_(read, Object.keys(files)) });
    return out;
  }
  if (depth > 0) return out;
  parts.forEach(function (p) {   // a zip of workbooks (ICICI: about 150), each handed over as it is read, so a run short of time can stop between two
    var n = p.getName();
    if (out.cut || !/\.xlsx?$/i.test(n) || /(^|\/)(__MACOSX|\.)/.test(n)) return;
    if (skip && skip(n)) { out.had++; return; }       // saved by an earlier run
    if (R && fhOver_(R)) { out.cut = true; return; }   // the next run carries on from here
    var k = fhSniff_(p.getBytes());
    if (k) fhBooks_(p, k, n, 1).forEach(give);
  });
  return out;
}

/** .xls: open as a temporary Google Sheet, read every tab, delete the copy. */
function fhReadXls_(blob) {
  try { blob.setContentType('application/vnd.ms-excel'); } catch (e0) { /* keep the type it came with */ }   // NJ's server sends a type Drive refuses
  var file = Drive.Files.insert({ title: '_fund_holdings_temp_' + Date.now(), mimeType: MimeType.GOOGLE_SHEETS }, blob, { convert: true });
  try {
    return SpreadsheetApp.openById(file.id).getSheets().map(function (sh) { return { name: sh.getName(), rows: sh.getDataRange().getValues() }; });
  } finally {
    try { Drive.Files.remove(file.id); } catch (e) { Logger.log('Temporary file not removed: ' + e.message); }
  }
}

/** .xlsx parts (read(path) -> text) -> [{name, rows}] in workbook order. Plain text parsing, no Drive. */
function fhXlsxSheets_(read, names) {
  var shared = fhSharedStrings_(read('xl/sharedStrings.xml') || '');
  var wb = read('xl/workbook.xml') || '', rels = read('xl/_rels/workbook.xml.rels') || '', relMap = {}, sheets = [], m;
  var rre = /<(?:\w+:)?Relationship\b([^>]*?)\/?>/g;
  while ((m = rre.exec(rels))) { var id = fhAttr_(m[1], 'Id'), tg = fhAttr_(m[1], 'Target'); if (id && tg) relMap[id] = tg; }
  var sre = /<(?:\w+:)?sheet\b([^>]*?)\/?>/g;
  while ((m = sre.exec(wb))) {
    var rid = fhAttr_(m[1], 'r:id');
    if (!rid) { var mm = m[1].match(/\s[\w.-]+:id\s*=\s*["']([^"']+)["']/); rid = mm ? mm[1] : ''; }
    var t = relMap[rid];
    if (!t) continue;
    sheets.push({ name: fhXml_(fhAttr_(m[1], 'name')), path: t.charAt(0) === '/' ? t.slice(1) : 'xl/' + t.replace(/^\.\//, '') });
  }
  if (!sheets.length) {
    names.filter(function (n) { return /^xl\/worksheets\/[^\/]+\.xml$/.test(n); }).sort().forEach(function (p) { sheets.push({ name: p.replace(/^.*\/|\.xml$/g, ''), path: p }); });
  }
  return sheets.map(function (s) { var x = read(s.path); return { name: s.name, rows: x ? fhSheetRows_(x, shared) : [] }; });
}

function fhSharedStrings_(xml) {
  var out = [], re = /<(?:\w+:)?si\b[^>]*?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?si>)/g, m;
  while ((m = re.exec(xml))) out.push(fhTexts_((m[1] || '').replace(/<(?:\w+:)?rPh\b[\s\S]*?<\/(?:\w+:)?rPh>/g, '')));
  return out;
}

function fhTexts_(xml) {
  var s = '', re = /<(?:\w+:)?t\b[^>]*?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?t>)/g, m;
  while ((m = re.exec(xml))) s += m[1] || '';
  return fhXml_(s);
}

/** One worksheet's XML -> rows of cell values (strings, numbers, booleans; '' for empty). */
function fhSheetRows_(xml, shared) {
  var rows = [], rre = /<(?:\w+:)?row\b[^>]*?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?row>)/g, m;
  while ((m = rre.exec(xml))) {
    var cells = [], cre = /<(?:\w+:)?c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g, c, col = 0;
    while ((c = cre.exec(m[1] || ''))) {
      var ref = fhAttr_(c[1], 'r'), t = fhAttr_(c[1], 't'), body = c[2] || '';
      if (ref) col = fhColIdx_(ref);
      var vm = body.match(/<(?:\w+:)?v\b[^>]*>([\s\S]*?)<\/(?:\w+:)?v>/), v = '';
      if (t === 's') v = vm ? (shared[Number(vm[1])] || '') : '';
      else if (t === 'inlineStr') v = fhTexts_(body);
      else if (t === 'str' || t === 'e') v = vm ? fhXml_(vm[1]) : '';
      else if (t === 'b') v = vm ? vm[1] === '1' : '';
      else if (vm) { var num = Number(vm[1]); v = vm[1] !== '' && isFinite(num) ? num : fhXml_(vm[1]); }
      cells[col] = v;
      col++;
    }
    for (var i = 0; i < cells.length; i++) if (cells[i] === undefined) cells[i] = '';
    rows.push(cells);
  }
  return rows;
}

function fhColIdx_(ref) {
  var s = String(ref).toUpperCase().replace(/[^A-Z]/g, ''), n = 0;
  for (var i = 0; i < s.length; i++) n = n * 26 + (s.charCodeAt(i) - 64);
  return n - 1;
}

/* =============================== the holdings table =============================== */

/** One sheet holding several schemes one under another (UTI): each scheme's rows, cut a few rows above its table header.
 *  A second header only starts a new scheme when a scheme name sits above it (not a derivatives table's heading) - and a row
 *  of the table itself is not a name: Tata repeats the header for the debt part, right under a holding called "TATA SILVER
 *  EXCHANGE TRADED FUND" or a section called "C) MUTUAL FUND UNITS". */
function fhBlocks_(rows) {
  var cuts = [0], last = -1;
  for (var r = 0; r < rows.length; r++) {
    if (!fhHeader_([rows[r]])) continue;
    if (last >= 0) {
      var top = Math.max(last + 1, r - 8), near = rows.slice(Math.max(top, r - 2), r);
      var above = rows.slice(top, r).filter(function (row) { return !fhTableRow_(row); });
      if (fhTitle_(above, above.length, true) && !/derivativ|futures?|hedg|swap/i.test(near.map(function (x) { return (x || []).join(' '); }).join(' '))) cuts.push(top);
    }
    last = r;
  }
  if (cuts.length < 2) return [rows];
  return cuts.map(function (c, i) { return rows.slice(c, i + 1 < cuts.length ? cuts[i + 1] : rows.length); });
}

/** Rows of one sheet -> { name: scheme name from the top rows, rows: [{name, isin, ind, qty, w, head}] } or null.
 *  A "Derivatives" table below the Grand Total (as PPFAS gives its futures) is read too: its short futures are the hedge. */
/** A row that belongs to a holdings table: a holding or a total (it has an ISIN, or two figures), or a lettered or numbered
 *  section heading ("C) MUTUAL FUND UNITS", "(I) GOVERNMENT SECURITIES"). */
function fhTableRow_(row) {
  var nums = 0, isin = false, first = '';
  (row || []).forEach(function (v) {
    if (typeof v === 'number') { nums++; return; }
    var t = typeof v === 'string' ? v.trim() : '';
    if (!t) return;
    if (!first) first = t;
    if (/^IN[A-Z0-9]{10}$/.test(t)) isin = true;
  });
  return isin || nums >= 2 || /^\(?[a-z0-9]{1,4}\)\s/i.test(first);
}

function fhParseSheet_(rows) {
  var H = fhHeader_(rows);
  if (!H) return null;
  var out = [], major = '', minor = '', mode = 'main', D = null, recent = [], sec = 0, lastTot = null, run = 0;   // lastTot: the figure on the last total row, until a holding follows; run: the weights so far
  for (var r = H.r + 1; r < rows.length; r++) {
    var row = rows[r] || [], first = '';
    for (var c = 0; c < row.length && !first; c++) if (typeof row[c] === 'string' && row[c].trim()) first = row[c].replace(/\s+/g, ' ').trim();
    if (mode === 'after') {   // below the Grand Total: only a derivatives table is read (its header, or the line above it, says so)
      D = fhDerivHeader_(row);
      if (D && /derivativ|futures?|hedg/i.test(recent.concat(row.map(String)).join(' '))) { mode = 'deriv'; minor = ''; }
      else if (first) recent = recent.concat(first).slice(-2);
      continue;
    }
    if (mode === 'deriv') {
      if (/^total\b/i.test(first) || /^(#|\$|~|\^|notes?\b|\d+\.\s)/i.test(first)) break;
      var dn = fhStr_(row[D.name]) || first, dw = D.w >= 0 ? fhWeight_(row[D.w]) : null, dq = D.qty >= 0 ? fhNum_(row[D.qty]) : null;
      if (/\btotal\b/i.test(first)) continue;
      if (dw === null && dq === null) { if (dn) minor = dn; continue; }   // "Index / Stock Futures", "Index / Stock Options"
      var isShort = D.side >= 0 && /short|sell/i.test(fhStr_(row[D.side]));
      if (isShort && dw !== null) dw = -Math.abs(dw);   // "Short" in its own column
      if (isShort && dq !== null) dq = -Math.abs(dq);
      // A table with a quantity but no % (Trust) carries no weight of its own: the stock it hedges is already counted in full.
      if (dn) out.push({ name: dn, isin: '', ind: '', qty: dq, w: dw === null ? 0 : dw, mj: 'derivatives', mn: minor, sec: -1, below: true, qtyOnly: D.w < 0 });
      continue;
    }
    var H2 = fhHeader_([row]);   // a header again: the same columns go on; other columns are another table (UTI's defaults list)
    if (H2) { if (H2.isin !== H.isin || H2.w !== H.w) { mode = 'after'; recent = []; } continue; }
    var name = H.name >= 0 ? fhStr_(row[H.name]) : '';
    var isin = fhStr_(row[H.isin]).toUpperCase().replace(/\s+/g, '');
    if (!fhIsinOk_(isin)) isin = '';
    var w = fhWeight_(row[H.w]), tiny = w === 0 && fhNum_(row[H.w]) === null;
    if (!name && !first && w === null) continue;
    var GT = /^(grand[\s_]*total|total[\s_]*net[\s_]*assets|net[\s_]*assets\s*$)/i;   // "GRAND_TOTAL" (NJ)
    if (GT.test(name) || GT.test(first)) { mode = 'after'; continue; }
    if (!isin && (/(\b|_)total(\b|_)/i.test(name) || /^(sub[\s_]*)?total(\b|_)/i.test(first))) { sec++; if (w !== null) lastTot = w; continue; }
    if (!isin && w === null) {   // a section heading
      var hd = name || first;
      if (fhIsMajor_(hd)) { major = hd; minor = ''; lastTot = null; } else minor = hd;
      sec++;
      continue;
    }
    // Jio BlackRock prints a section's total once more on the next section's heading row: "Sub Total 72.03", then
    // "Money Market Instruments | 72.03". A heading that carries the figure of the total just above it, with no holding in
    // between, is that total again - not a holding of 72%. A cash line is never taken for one.
    var hd2 = name || first;
    if (!isin && lastTot !== null && fhIsMajor_(hd2) && !/cash|treps|tri-?\s?party|repo|cblo|net\s*(current|receiv)|margin|call\s*money/i.test(hd2) &&
        (H.qty < 0 || fhNum_(row[H.qty]) === null) && Math.abs(w - lastTot) <= Math.max(Math.abs(w) * 0.002, 1e-6)) { major = hd2; minor = ''; sec++; lastTot = null; continue; }
    if (w === null) continue;
    if (!name) name = first;
    if (!name && !isin) continue;
    var prev = out[out.length - 1], qty = H.qty >= 0 ? fhNum_(row[H.qty]) : null;
    if (prev && prev.r === r - 1 && prev.name === name && prev.isin === isin && prev.w === w && prev.qty === qty && w && (isin || qty !== null)) { prev.r = r; continue; }   // the same line twice (quant); two repo deals of the same size are not (HSBC)
    // A total written under the last item's own name: "Margin placed with CCIL" 0.04, "Net Receivables / (Payables)" 0.53, then
    // "Net Receivables / (Payables)" 0.62 (Mahindra Manulife). It is the two together - or the one alone when the margin is
    // nil - but written as whatever makes the sheet add up to 100, so it can be up to 0.05 away from their sum. Counting it would
    // count the cash twice. Only for a line of that kind: two repo deals of the same size are two holdings.
    var prev2 = out[out.length - 2], unit = run > 2.5 ? 1 : 0.01;   // weights in percent, or as fractions (the rows above add up to about 1)
    var near = function (x) { return Math.abs(w - x) <= Math.max(0.1 * unit, Math.abs(w) * 0.002); };
    if (prev && !isin && !prev.isin && prev.r === r - 1 && prev.name === name && /receivable|payable|net\s*current/i.test(name) &&
        (near(prev.w) || (prev2 && !prev2.isin && near(prev.w + prev2.w)))) continue;
    var dex = H.dex >= 0 ? fhNum_(row[H.dex]) : null, unh = H.unh >= 0 ? fhNum_(row[H.unh]) : null;
    out.push({ name: name, isin: isin, ind: H.ind >= 0 ? fhStr_(row[H.ind]) : '', qty: qty, w: w,
      dex: dex, unh: unh, mj: major, mn: minor, sec: sec, tiny: tiny, r: r });
    lastTot = null;
    run += Math.abs(w);
  }
  out = fhSubtotals_(out);
  out.forEach(function (h) { h.head = (h.mj + ' | ' + h.mn).toLowerCase(); delete h.mj; delete h.mn; delete h.sec; delete h.fx; delete h.tiny; delete h.r; });
  return { name: fhTitle_(rows, H.r), rows: out, asOn: fhAsOn_(rows, H.r) };
}

/** An ISIN: 12 characters; one from outside India must also pass the check digit (so "GSECREPO1183", a repo's code, is not one). */
function fhIsinOk_(s) {
  if (!/^[A-Z]{2}[A-Z0-9]{9}\d$/.test(s)) return false;
  if (/^IN/.test(s)) return true;
  var d = s.replace(/[A-Z]/g, function (c) { return String(c.charCodeAt(0) - 55); }), sum = 0;
  for (var k = d.length - 1, dbl = false; k >= 0; k--, dbl = !dbl) { var x = Number(d.charAt(k)); if (dbl) { x *= 2; if (x > 9) x -= 9; } sum += x; }
  return sum % 10 === 0;
}

/** A "% to net assets" cell: a number, 0 for a footnote mark ("^" = under 0.01%), null when empty or "Nil". */
function fhWeight_(v) {
  var n = fhNum_(v);
  return n === null && typeof v === 'string' && /^[\^$#*~@]+$/.test(v.trim()) ? 0 : n;
}

/** Some files (ICICI) print each section's subtotal on its heading row: "Equity & Equity Related Instruments | 67.60%".
 *  A row without an ISIN whose weight is the sum of the rows right under it is such a heading, not a holding:
 *  it is dropped and its name becomes those rows' heading. Cash lines and derivatives are never headings. */
function fhSubtotals_(out) {
  var cash = /^(treps|tri-?\s?party|reverse\s*repo|c?blo\b|net\s*(current|receivable)|cash\s*margin|margin\b|call\s*money)/i;
  var deriv = /\bfut|futures?\b|options?\b|swaps?\b|\b(call|put)\b/i;
  var headLike = /^(others?\b|listed|unlisted|privately|awaiting|units?\s+of|(term|fixed)\s*deposits?$|deposits?\s*\()/i;
  var key = function (t) { return String(t).toLowerCase().replace(/[^a-z0-9]+/g, ''); };
  var drop = [], big = 0;
  out.forEach(function (x) { big = Math.max(big, Math.abs(x.w)); });
  var tinyMax = big > 1.5 ? 0.01 : 0.0001;   // a "^" row is under 0.01% (0.0001 when weights are fractions)
  for (var i = out.length - 1; i >= 0; i--) {
    var h = out[i];
    if (h.isin || !(h.w > 0) || h.sec < 0 || deriv.test(h.name)) continue;
    var tol = Math.max(h.w * 0.002, 1e-7), s = 0, hasIsin = false, hk = key(h.name), same = hk.length >= 3, major = fhIsMajor_(h.name);
    var hn = h.name.replace(/\s+/g, ' ').trim().toLowerCase();
    for (var j = i + 1; j < out.length; j++) {
      if (drop[j]) continue;
      s += out[j].w;
      if (out[j].isin) hasIsin = true;
      if (out[j].tiny) tol += tinyMax;
      if (key(out[j].name).indexOf(hk) !== 0 || out[j].name.replace(/\s+/g, ' ').trim().toLowerCase() === hn) same = false;   // "Gold" over "Gold (995 Purity)"
      var nx = out[j + 1];
      if (Math.abs(s - h.w) > tol || (nx && nx.isin && nx.sec === out[j].sec)) continue;
      if (!same && (cash.test(h.name) || !(hasIsin || headLike.test(h.name)))) continue;
      drop[i] = true;
      for (var k = i + 1; k <= j; k++) {
        var x = out[k], bit = major ? 1 : 2;
        if (x.fx & bit) continue;   // a heading nearer the row already named it
        if (major) x.mj = h.name; else x.mn = h.name;
        x.fx = (x.fx || 0) | bit;
      }
      break;
    }
  }
  return out.filter(function (h, n) { return !drop[n]; });
}

/** The header row: needs an ISIN column and a "% to net assets" (or NAV / AUM) column. A gold or silver ETF holds bars,
 *  which have no ISIN, so a "Quantity (in Kgs)" column stands in for it. */
function fhHeader_(rows) {
  for (var r = 0; r < Math.min(rows.length, 60); r++) {
    var row = rows[r] || [], H = { r: r, isin: -1, w: -1, name: -1, ind: -1, qty: -1, dex: -1, unh: -1 }, kgs = false;
    for (var c = 0; c < row.length; c++) {
      var t = typeof row[c] === 'string' ? row[c].replace(/\s+/g, ' ').trim() : '';
      if (!t) continue;
      if (H.isin < 0 && /\bisin\b/i.test(t)) H.isin = c;
      else if (H.unh < 0 && /^unhedged\b/i.test(t) && /%|percent/i.test(t)) H.unh = c;   // "Unhedged % to NAV" (HDFC): the rest of the row is hedged
      else if (H.dex < 0 && /derivativ/i.test(t) && /%|percent/i.test(t)) H.dex = c;   // "Outstanding derivative exposure as % to net assets" (Franklin): the row's own hedge
      else if (H.w < 0 && /%|percent/i.test(t) && /net\s*assets?|\bnav\b|\baum\b|to\s*net|of\s*net/i.test(t)) H.w = c;
      else if (H.ind < 0 && /industry|rating|sector/i.test(t)) H.ind = c;
      else if (H.qty < 0 && /quantity|\bqty\b|no\.?\s*of\s*(shares|units)/i.test(t)) { H.qty = c; if (/\b(kgs?|gms?|grams?|kilos?|ounces?|oz)\b/i.test(t)) kgs = true; }
      else if (H.name < 0 && /name|instrument|security|issuer|company|scrip/i.test(t) && !/value|yield|ytm|ytc/i.test(t)) H.name = c;
    }
    if ((H.isin >= 0 || (kgs && H.name >= 0)) && H.w >= 0) {
      if (H.name < 0) H.name = H.isin > 0 ? H.isin - 1 : -1;
      return H;
    }
  }
  return null;
}

/** The header of a derivatives table below the Grand Total: an instrument name column and a % column, no ISIN needed. */
function fhDerivHeader_(row) {
  var D = { name: -1, w: -1, qty: -1, side: -1 };
  for (var c = 0; c < (row || []).length; c++) {
    var t = typeof row[c] === 'string' ? row[c].replace(/\s+/g, ' ').trim() : '';
    if (!t) continue;
    if (D.w < 0 && /%|percent/i.test(t) && /net\s*assets?|\bnav\b|\baum\b|to\s*net|of\s*net/i.test(t)) D.w = c;
    else if (D.qty < 0 && /quantity|\bqty\b/i.test(t)) D.qty = c;
    else if (D.side < 0 && /^long\s*\/\s*short$|^(position|buy\s*\/\s*sell)$/i.test(t)) D.side = c;
    else if (D.name < 0 && /name|instrument|derivativ|underlying/i.test(t) && !/value|yield/i.test(t)) D.name = c;
  }
  // Most tables give a % of net assets. Trust's hedging table gives only the underlying, "Long / Short" and a quantity.
  return D.name >= 0 && (D.w >= 0 || (D.qty >= 0 && D.side >= 0)) ? D : null;
}

function fhIsMajor_(t) {
  var s = String(t).trim();
  if (/^\(?[a-h]\)|^\(?[a-h]\.\s|^\((i|ii|iii|iv|v|vi)\)/.test(s)) return false;   // (a) Listed..., (b) Unlisted...: a sub-heading
  s = s.replace(/^\s*([ivx]+|\d+|[a-z])[\.\)]\s*/i, '');
  return /^(equity|debt|money\s*market|derivative|others?\b|units|mutual\s*fund|investment|reits?\b|invits?\b|real\s*estate|infrastructure\s*investment|treasury|government|central\s*government|state\s*government|fixed\s*deposit|deposits?\b|cash|gold|silver|exchange\s*traded|foreign|overseas|international|preference|warrants?|treps|tri-?\s?party|reverse\s*repo|net\s*(current|receivable)|bonds?\b|debentures?|commercial\s*paper|certificate|securiti[sz]ed|alternative\s*investment|short\s*term\s*deposit)/i.test(s);
}

/** The scheme's name from the rows above the table ('' when there's none). */
function fhTitle_(rows, h, loose) {
  var afterMF = false;   // "HSBC Mutual Fund" on the line above: the next line is the scheme, even without the word "Fund"
  for (var r = 0; r < Math.min(h, 15); r++) {
    var row = rows[r] || [];
    for (var c = 0; c < row.length; c++) {
      var cell = typeof row[c] === 'string' ? row[c] : '';
      if (!cell.trim()) continue;
      // the fund house, the scheme and its description can share one cell, each on its own line (HSBC): try the lines first
      var lines = /[\r\n]/.test(cell) ? cell.split(/[\r\n]+/) : [], cands = lines.concat(cell), head = '';
      for (var q = 0; q < cands.length; q++) {
      var t = cands[q].replace(/\s+/g, ' ').trim(), mfJust = afterMF, piece = q < lines.length;   // only the line right after the fund house's name counts
      afterMF = false;
      if (!piece) head = '';
      if (t.length > 300) t = t.replace(/\s*\([\s\S]*$/, '').trim();   // a name with a long description in brackets after it (Nippon's liquid ETF)
      if (!t || t.length > 300) { head = ''; continue; }
      // A footnote, a sentence or the fund house's address is not a name. UTI stacks all its schemes in one sheet, each table
      // right after the last one's notes ("(e) Total investments in foreign securities..."); Motilal Oswal heads every sheet
      // with "(Investment Manager for Motilal Oswal Mutual Fund)".
      if (!loose && (/^\(\s*[a-z0-9]{1,3}\s*\)|^[*#~^$@●•]|^(this|these|notes?|as\s+per|disclaimer|registered\s+office|toll\s*free|cin|(call|put)\s+options?\s+written)\b|^\d{1,2}[.)]\s|\binvestment\s+manager\b|\bregistration\s+no\b|\bpercentage\s+of\b/i.test(t) || /^\([^()]*\)$/.test(t))) { head = ''; continue; }
      var p = t.match(/portfolio\s+(?:statement\s+)?(?:of|for)\s+(.+?)\s+(?:as\s+(?:on|at)|for\s+(?:the\s+(?:month|period)|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b))/i);
      if (p) t = p[1];
      else if (/as\s+(on|at)\b|^(monthly\s+)?portfolio|asset\s+management|\btrustee|^name\s+of\s+the\s+mutual\s+fund|^(sub\s*)?total\b|^scheme\s*code/i.test(t)) { head = ''; continue; }
      if (/^(back|go|return)\s+to\b|^click\b|^home$/i.test(t)) { head = ''; continue; }   // a navigation label, not a scheme ("Back to Index" on Choice's sheets)
      t = t.replace(/^(name\s*of\s*(the\s*)?scheme|scheme\s*name)\s*[:\-]?\s*|^scheme\s*[:\-]\s*/i, '').replace(/^[A-Z]{1,4}\d{1,3}\s*-\s*(?=[A-Za-z])/, '');   // "IB19-Groww ...": the fund house's own code
      var kw = /fund|scheme|etf|fof\b|plan\b|yoja?na|\bfmp\b|ind(ex|x)\b/i, cut = t.replace(/\s*\(.*$/, '').trim();
      t = (kw.test(cut) ? cut : t.replace(/\s*\(\s*an?\s+(open|close|interval)[\s\S]*$/i, ''))   // "(60:40)" belongs to the name, "(An open ended...)" does not
        .replace(/\s*[-–:,]\s*an?\s+open[\s-]*ended.*$/i, '').trim();
      if (/mutual\s*fund$/i.test(t)) { afterMF = true; head = ''; continue; }
      var named = !!p || kw.test(t) || (mfJust && t.length > 5 && t.length < 80 && !/[:,\d]/.test(t));   // "Portfolio statement of X as on": X is the scheme, even without the word "Fund"
      // A name wrapped over two lines of one cell ("Nippon India Nifty Auto" / "Index Fund"): the first part waits for the rest.
      if (named && head) t = head + ' ' + t;
      if (!named || !/\s/.test(t) || /^\(?an?\s+(open|close|interval)/i.test(t)) {
        head = piece && !named && /[a-z]{3}/i.test(t) && !/^\(|[:@|]/.test(t) && t.length < 120 ? (head ? head + ' ' : '') + t : '';
        continue;
      }
      t = t.replace(/[\s^#*~$@]+$/, '');   // footnote marks after the name: "Union Overnight Fund^^"
      if (!loose && !fhNorm_(t)) { head = ''; continue; }   // only plan and option words ("Direct Plan - IDCW" over a table of NAVs): not a scheme
      if (t === t.toUpperCase()) t = t.toLowerCase().replace(/(^|[^a-z0-9_'\u2019])([a-z])/g, function (x, a, b) { return a + b.toUpperCase(); }).replace(/\b(Elss|Etf|Etfs|Fof|Psu|Bse|Nse|Us|Esg|Mnc|Nasdaq|Sbi|Hdfc|Icici|Uti|Dsp|Lic|Ppfas|Pgim|Mf|Fmp|Sdl|Ii|Iii|Iv|It|Pse|Msci|Crisil|Ibx|Aaa)\b/g, function (x) { return x.toUpperCase(); });
      return t;
      }
    }
  }
  return '';
}

/** The month a sheet says it is for, as "2026-08": "as on August 31, 2026", "for the period ended 31.08.2026", "for October
 *  2026", or a date cell beside "as on :". "" when it does not say. Only a date that follows such words counts, because a
 *  scheme's own name can hold a month too ("... SDL Plus Gilt November 2026 Index Fund"). */
function fhAsOn_(rows, h) {
  var MON = 'jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec';
  var hint = '(?:as\\s+(?:on|at|of)|end(?:ed|ing)(?:\\s+on)?|for(?:\\s+the)?(?:\\s+(?:month|period))?(?:\\s+of)?|dated)\\s*:?\\s*';
  var pats = [
    [new RegExp(hint + '\\d{1,2}(?:st|nd|rd|th)?[\\s\\/.,-]*(' + MON + ')[a-z]*\\.?[\\s\\/.,\'-]*(\\d{4}|\\d{2})(?!\\d)', 'i'), 2, 1],   // 31 Aug 2026
    [new RegExp(hint + '(' + MON + ')[a-z]*\\.?[\\s\\/.,-]*\\d{1,2}(?:st|nd|rd|th)?[\\s,_]+(\\d{4})(?!\\d)', 'i'), 2, 1],                // August 31, 2026
    [new RegExp(hint + '(' + MON + ')[a-z]*\\.?[\\s\\/.,\'-]*(\\d{4})(?!\\d)', 'i'), 2, 1],                                               // October 2026
    [new RegExp(hint + '\\d{1,2}[\\/.-](\\d{1,2})[\\/.-](\\d{4})(?!\\d)', 'i'), 2, 1],                                                    // 31.08.2026
    [new RegExp(hint + '(\\d{4})[\\/.-](\\d{1,2})[\\/.-]\\d{1,2}(?!\\d)', 'i'), 1, 2]                                                     // 2026-08-31
  ];
  var key = function (y, mo) {
    y = Number(y); if (y < 100) y += 2000;
    var m = /^\d+$/.test(mo) ? Number(mo) : MON.split('|').indexOf(String(mo).toLowerCase().slice(0, 3)) + 1;
    return y >= 2015 && y <= 2099 && m >= 1 && m <= 12 ? y + '-' + ('0' + m).slice(-2) : '';
  };
  for (var r = 0; r < Math.min(h, 25); r++) {
    var row = rows[r] || [], text = '', asks = false, day = null;
    for (var c = 0; c < row.length; c++) {
      var v = row[c];
      if (typeof v === 'string') { text += ' ' + v; if (/(?:as\s+(?:on|at|of)|end(?:ed|ing))\s*:?\s*$/i.test(v.trim())) asks = true; }
      else if (day === null && Object.prototype.toString.call(v) === '[object Date]') day = v;
      else if (day === null && typeof v === 'number' && v > 42000 && v < 73000 && v === Math.floor(v)) day = v;
    }
    text = text.replace(/\s+/g, ' ');
    for (var i = 0; i < pats.length; i++) {
      var x = text.match(pats[i][0]), k = x ? key(x[pats[i][1]], x[pats[i][2]]) : '';
      if (k) return k;
    }
    if (asks && day !== null) {   // "PORTFOLIO STATEMENT AS ON :" with the date in the next cell (SBI): a date, or Excel's day number
      if (typeof day !== 'number') return fhMonthStr_(day);
      var d = new Date(Date.UTC(1899, 11, 30) + day * 86400000);
      return d.getUTCFullYear() + '-' + ('0' + (d.getUTCMonth() + 1)).slice(-2);
    }
  }
  return '';
}


/** What a holding is: Equity, Foreign Equity, Debt, Money Market, Cash, REIT/InvIT, Gold, Silver, Fund Units, Derivative, Other. */
function fhAsset_(h) {
  var n = String(h.name || '').toLowerCase(), hd = String(h.head || '').toLowerCase(), i = String(h.isin || '').toUpperCase();
  var ty = i.slice(7, 9), all = n + ' | ' + hd, foreign = !!i && !/^IN/.test(i);
  if ((/derivative|\bfutures?\b|\boptions?\b|\bswaps?\b|\birs\b/.test(hd) || /\bfutures?\b|\bfut\b|\bswaps?\b|\birs\b|\b(call|put)\s+options?\b|covered\s*calls?\b/.test(n)) &&
      !/margin|\bcash\b|treps|repo|receivable|payable/.test(n)) return 'Derivative';
  if (h.w < 0 && /^IN[E9]/.test(i) && ty === '01') return 'Derivative';   // a short future listed under the stock's own ISIN (Tata)
  var metal = !i && fhMetal_(h);
  if (metal && h.w < 0) return 'Derivative';   // a short commodity future
  if (metal) return metal === 'gold' ? 'Gold' : metal === 'silver' ? 'Silver' : 'Other';   // gold, silver, copper... held physically or as futures
  if (!i && /\btreps\b|tri-?\s?party|reverse\s*repo|\brepo\b|\bcblo\b|net\s*current|receivable|payable|\bcash\b|margin|call\s*money|collateral|clearing\s*corporation/.test(n)) return 'Cash';
  if (!i && h.w < 0) return 'Derivative';   // a short future with neither ISIN nor "future" in its name (DSP: "Reliance Industries Limited")
  if (/^IN[0-8]/.test(i)) return /t-?\s?bills?\b|treasury|\bdtb\b|\btb\b|cash\s*management/.test(all) ? 'Money Market' : 'Debt';   // government
  if (/^IN[E9]/.test(i) && ty === '01') return 'Equity';                       // Indian shares (IN9 = partly paid)
  if (/^INE/.test(i) && (ty === '25' || ty === '23')) return 'REIT/InvIT';
  if (/^INE/.test(i) && (ty === '14' || ty === '16')) return 'Money Market';   // commercial paper, certificate of deposit
  if (/\breits?\b|\binvits?\b|real\s*estate\s*investment|infrastructure\s*investment\s*trust/.test(all))
    return /^INE/.test(i) && (ty === '07' || ty === '08') ? 'Debt' : 'REIT/InvIT';   // its bonds ("7.54% Mindspace Business Parks REIT", INE0CCU07132) are debt, its units are not
  if (/^INF/.test(i) || /mutual\s*fund|units\s*of|exchange\s*traded|\betfs?\b|fund\s*of\s*funds?|\bfofs?\b|overseas\s*fund|ucits/.test(hd) ||
      (foreign && /\betfs?\b|ucits|\bfund\b/.test(n))) {
    if (/\bgold\b/.test(n)) return 'Gold';
    if (/\bsilver\b/.test(n)) return 'Silver';
    return foreign ? 'Foreign Equity' : 'Fund Units';
  }
  if (!/^INE/.test(i) && !foreign) {
    if (/\btreps\b|tri-?\s?party|reverse\s*repo|\brepo\b|\bcblo\b|net\s*current|receivable|payable|\bcash\b|margin|call\s*money|collateral|clearing\s*corporation/.test(all)) return 'Cash';
    if (/fixed\s*deposit|term\s*deposit|\bfds?\b|deposits?\s*(with|placed)/.test(all)) return 'Cash';
  }
  if (!/^INE/.test(i) && /\bgold\b/.test(n) && !/equity|share/.test(hd)) return 'Gold';   // not "Liquid Gold Series" (a gold-loan PTC)
  if (!/^INE/.test(i) && /\bsilver\b/.test(n) && !/equity|share/.test(hd)) return 'Silver';
  if (/certificate\s*of\s*deposit|commercial\s*paper|money\s*market|t-?\s?bills?\b|treasury\s*bill|re-?discount/.test(all)) return 'Money Market';
  if (/debt|\bbonds?\b|debentures?|\bncds?\b|non[\s-]*convertible|government\s*securit|\bg-?secs?\b|state\s*development|\bsdls?\b|securiti[sz]ed|pass\s*through|\bptcs?\b|zero\s*coupon|perpetual/.test(all)) return 'Debt';
  if (foreign || /foreign|overseas|international|\badrs?\b|\bgdrs?\b/.test(hd)) return 'Foreign Equity';
  if (/equity|\bshares?\b|\bstocks?\b|listed|awaiting\s*listing|preference|warrants?|\brights\b/.test(all) || /^INE/.test(i)) return 'Equity';
  return 'Other';
}

/** How much of each Indian stock is hedged by short futures (h.hedged, % of the fund): that part is an arbitrage position.
 *  A future is matched to its stock by name; a short future that matches none (an index future, a name written differently)
 *  hedges the remaining Indian stocks in proportion. With no futures in the file, stocks under an "Arbitrage" heading are hedged. */
function fhHedge_(hs) {
  var eq = hs.filter(function (h) { return h.asset === 'Equity'; });
  var shorts = hs.filter(function (h) { return h.asset === 'Derivative' && (h.w < 0 || (h.qty !== null && h.qty < 0)) && !fhMetal_(h); });
  var inTable = shorts.filter(function (h) { return !h.below; });
  if (inTable.length) shorts = inTable;   // the notes below may list the same futures again
  var arbHead = function (h) { return /arbitrage|hedged/.test(h.head || ''); }, pool = 0, free = 0;
  var dex = false;   // some files give each stock's own short future on its row: an "unhedged %" column (HDFC) or a "derivative exposure %" one (Franklin)
  eq.forEach(function (h) {
    var has = (h.unh !== null && h.unh !== undefined) || h.dex < 0, own = has ? (h.unh === null || h.unh === undefined ? -h.dex : h.w - h.unh) : 0;
    h.hedged = Math.min(Math.max(own, 0), Math.max(h.w, 0));
    h.key = fhCoKey_(h.name);
    if (has) dex = true;
  });
  shorts.forEach(function (f) {
    var amt = Math.abs(f.w), k = fhCoKey_(fhFutBase_(f.name));
    var c = f.isin ? eq.filter(function (h) { return h.isin === f.isin; }) : [];
    if (!c.length) c = k ? eq.filter(function (h) { return h.key === k; }) : [];
    if (!c.length && k) {   // "RELIANCE INDUSTRIES LTD-NOV2026": the longest stock name the future's name starts with
      var best = 0;
      eq.forEach(function (h) { if (h.key && k.indexOf(h.key) === 0 && h.key.length > best) best = h.key.length; });
      if (best > 3) c = eq.filter(function (h) { return h.key.length === best && k.indexOf(h.key) === 0; });
    }
    c.sort(function (a, b) { return (arbHead(b) ? 1 : 0) - (arbHead(a) ? 1 : 0); });
    if (f.qtyOnly && f.qty) {   // a hedging table that gives the short's quantity but no % (Trust): hedge that share of the stock
      c.forEach(function (h) {
        if (!(h.qty > 0) || !(h.w > 0)) return;
        var x = Math.min(h.w * Math.min(1, Math.abs(f.qty) / h.qty), Math.max(h.w - h.hedged, 0));
        if (x > 0) h.hedged += x;
      });
      return;
    }
    c.forEach(function (h) { var x = Math.min(amt, h.w - h.hedged); if (x > 0) { h.hedged += x; amt -= x; } });
    pool += amt;
  });
  if (!shorts.length && !dex) eq.forEach(function (h) { if (arbHead(h) && h.w > 0) h.hedged = h.w; });
  eq.forEach(function (h) { free += Math.max(h.w - h.hedged, 0); });
  if (pool > 0 && free > 0) { var k2 = Math.min(1, pool / free); eq.forEach(function (h) { h.hedged += Math.max(h.w - h.hedged, 0) * k2; }); }
  eq.forEach(function (h) { delete h.key; });
}

/** A commodity future (no ISIN): its bucket, 'gold', 'silver' or 'other'; '' for anything else. */
function fhMetal_(h) {
  var n = String(h.name || '').toLowerCase();
  if (h.isin || !/\b(gold|silver|copper|crude|zinc|alumin\w*|nickel|lead|natural\s*gas|cotton|cardamom|mentha)\b/.test(n)) return '';
  if (!/\(\s*[\d.,]+\s*(kgs?|gms|grams?|g|mt|bbl|mmbtu|bales?)\b|commodit(y|ies)\s*[\^*#~]*\s*$|physical|purity|\b99[59]\b|\bbars?\b/.test(n)) return '';
  return /\bgold\b/.test(n) ? 'gold' : /\bsilver\b/.test(n) ? 'silver' : 'other';
}

/** "Reliance Industries Limited November 2026 Future" -> "Reliance Industries Limited" */
function fhFutBase_(n) {
  return String(n || '').replace(/[\s_-]+\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}\s*$/, '')   // "Astral Limited_23/11/2026" (Trust's hedging table)
    .replace(/\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?[\s'-]*\d{2,4}\b.*$/i, '').replace(/\b(fut|futures?|options?)\b.*$/i, '');
}

/** A company name without Limited / Ltd / The / punctuation, for matching a future to its stock. */
function fhCoKey_(n) {
  return String(n || '').toLowerCase().replace(/&/g, ' and ').replace(/\b(limited|ltd|the|company|co|corporation|corp|inc)\b\.?/g, ' ').replace(/[^a-z0-9]+/g, '');
}

/** % split of one scheme. Hedged stock (fhHedge_) counts as Arbitrage, not Equity, and is left out of large / mid / small.
 *  Large / mid / small also count REITs / InvITs, as AMFI's list and the factsheets do. */
function fhBreakdown_(hs, mcap) {
  var b = { eqIn: 0, eqAb: 0, arb: 0, debt: 0, mm: 0, cash: 0, reit: 0, gold: 0, silver: 0, units: 0, other: 0,
    large: 0, mid: 0, small: 0, capNA: 0, india: 0, abroad: 0, total: 0, stocks: 0 };
  var dLong = 0, dShort = 0;
  hs.forEach(function (h) {
    if (h.asset === 'Derivative') {
      var mt = h.w < 0 ? fhMetal_(h) : '';
      if (mt) { b[mt] += h.w; b.arb -= h.w; return; }   // a short commodity future against metal held (Tata): arbitrage
      if (!h.below) { if (h.w > 0) dLong += h.w; else dShort += h.w; }
      return;
    }
    var net = h.w - (h.hedged || 0);
    if (h.asset === 'Equity') { b.eqIn += net; b.arb += h.hedged || 0; } else b[FH_ASSET_KEY[h.asset] || 'other'] += h.w;
    b.total += h.w;
    if ((h.asset === 'Equity' && net > 0.0001) || h.asset === 'Foreign Equity') b.stocks++;
    if (h.asset === 'Equity' || h.asset === 'REIT/InvIT') {
      var cap = mcap[h.isin] || '', v = h.asset === 'Equity' ? net : h.w;
      if (cap) h.cap = cap;
      if (cap === 'Large') b.large += v; else if (cap === 'Mid') b.mid += v; else if (cap === 'Small') b.small += v;
      else if (h.asset === 'Equity') b.capNA += v;
    }
    if (h.isin && !/^IN/.test(h.isin)) b.abroad += h.w;
  });
  // Some files count their futures in the 100% (Baroda BNP): a short's other side sits in cash, a long adds to equity
  var t2 = b.total + dLong + dShort;
  if ((dLong || dShort) && Math.abs(t2 - 100) < Math.abs(b.total - 100) - 0.5) { b.eqIn += dLong; b.capNA += dLong; b.cash += dShort; b.total = t2; }
  b.india = b.total - b.abroad;
  Object.keys(b).forEach(function (k) { if (k !== 'stocks') b[k] = fhRound_(b[k], 2); });
  return b;
}

/* =============================== matching to MF_Data =============================== */

/** A scheme name without plan / option words, spaces or punctuation: "Parag Parikh Flexi Cap Fund - Direct Plan - Growth" -> "paragparikhflexicap" */
function fhNorm_(s) {
  return String(s || '').toLowerCase().replace(/\bs\s*(?:&|and)\s*p\s+(?=bse\b)/g, '')   // "S&P BSE Sensex" has been "BSE Sensex" since 2024
    .replace(/&/g, ' and ')
    // a side pocket is its own scheme, also when AMFI writes it in brackets: "UTI - Credit Risk Fund (Segregated - 06032020)"
    .replace(/\(([^)]*segregated[^)]*)\)/g, ' $1 ').replace(/\([^)]*\)/g, ' ')
    .replace(/income\s+distribution\s+cum\s+capital\s+withdrawal/g, ' ').replace(/non[\s-]*cumulative/g, ' ')
    // one scheme sold in several ways is one scheme: "50% IDCW Donation Option" (HDFC's charity fund), "Lock in" / "No Lock in" (Axis Children's Fund)
    .replace(/\b\d+\s*%\s*idcw\s+donation\b/g, ' ').replace(/\b(?:compulsory\s+|no\s+)?lock[\s-]*in\b/g, ' ')
    // The debt categories were renamed in 2026, and a fund house's file and AMFI do not switch on the same day. Old and new come
    // out the same: "Short Duration" = "Short Term", "Low Duration" = "Ultra Short to Short Term", "Dynamic Bond" = "Dynamic Term",
    // "Floater" = "Floating Rate" = "Floating Interest Rates".
    .replace(/\bduration\b/g, 'term').replace(/\bultra\s+short\s+to\s+short\s+term\b/g, 'low term').replace(/\bdynamic\s+bond\b/g, 'dynamic term')
    .replace(/\bfloating\s+(?:interest\s+rates?|interest|rates?)\b/g, 'floater')
    // "X Gold ETF" and "X Gold ETF Fund of Fund" are two schemes: "fund of fund(s)" is kept, as "fof", however it is written
    .replace(/\bfunds?\s+of\s+funds?\b/g, ' fof ').replace(/\bfofs\b/g, 'fof').replace(/\bexchange\s+traded\s+funds?\b/g, ' etf ')
    .replace(/\bfixed\s+maturity\s+plans?\b/g, ' fmp ')
    // short forms fund houses use in their own files: "250Mom Qlty 100 Indx" (Groww), "Qlty 50" (DSP), "Edel Nifty Alpha..." (Edelweiss)
    .replace(/(\d)(?=[a-z])/g, '$1 ').replace(/([a-z])(?=\d)/g, '$1 ').replace(/\bqlty\b/g, 'quality').replace(/\bmom\b/g, 'momentum').replace(/\b(indx|idx)\b/g, 'index').replace(/\balloc\b/g, 'allocation').replace(/\badvt\b/g, 'advantage').replace(/\bedel\b/g, 'edelweiss')
    // a maturity month is written every way: "November 2026", "NOV 2026", "Sept 2027", "SEP27"
    .replace(/\b(jan)uary\b|\b(feb)ruary\b|\b(mar)ch\b|\b(apr)il\b|\b(jun)e\b|\b(jul)y\b|\b(aug)ust\b|\b(sep)t(?:ember)?\b|\b(oct)ober\b|\b(nov)ember\b|\b(dec)ember\b/g, function (a) { return a.slice(0, 3); })
    .replace(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[\s-]*(\d\d)\b(?!\d)/g, '$1 20$2')
    .replace(/\b(direct|regular|plan|option|options|growth|idcw|dividend|div|payout|pay\s*out|reinvestment|re-investment|reinvest|transfer|sweep|bonus|daily|weekly|fortnightly|monthly|quarterly|half\s*yearly|yearly|annual|periodic|cumulative|institutional|retail|super|the|funds?|scheme|mutual|of|and)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, '');
}

/** AMFI fund codes (all plans / options) of one scheme of one fund house. */
function fhMatch_(mf, house, name) {
  var list = mf.byHouse[String(house).toLowerCase()] || [], key = fhNorm_(name);
  if (!key) return [];
  var exact = list.filter(function (x) { return x.norm === key; });
  if (exact.length) return exact.map(function (x) { return x.code; });
  if (/segregated/i.test(name)) return [];   // a segregated portfolio is its own scheme: never the main scheme's codes
  // A name that only begins like a fund's (or the other way round) counts when one fund fits - and never across kinds: an ETF
  // is not its fund of funds, an index fund is not the ETF.
  var kind = function (n) { return (n.indexOf('fof') >= 0 ? 'f' : '') + (n.indexOf('etf') >= 0 ? 'e' : ''); }, kk = kind(key), groups = {};
  list.forEach(function (x) {
    if (x.norm && kind(x.norm) === kk && (x.norm.indexOf(key) === 0 || key.indexOf(x.norm) === 0)) (groups[x.norm] = groups[x.norm] || []).push(x.code);
  });
  var ks = Object.keys(groups);
  return ks.length === 1 ? groups[ks[0]] : [];
}

/* =============================== email =============================== */

function fhMissingCheck_(srcs, target, R) {
  var day = Number(Utilities.formatDate(new Date(), 'Asia/Kolkata', 'd')), key = fhKey_(target);
  if (day < FH_CFG.missingMailDay) return;
  var props = PropertiesService.getScriptProperties();
  if (props.getProperty('FH_MISSING_MAILED') === key) return;
  var late = srcs.filter(function (s) { return s.enabled && s.format && !/^auto$/i.test(s.format) && !(s.lastMonth >= key); }).map(function (s) { return s.name; });
  if (!late.length) return;
  R.problems.push('Still no ' + fhLabel_(target) + ' holdings file (late, or the URL format changed): ' + late.join(', '));
  props.setProperty('FH_MISSING_MAILED', key);
}

/** At most one email a day, only when something needs a look, never for a manual run. Same MailApp call as FundRule.js. */
function fhMail_(R, target, ss) {
  if (!R.problems.length || R.manual) return;
  var props = PropertiesService.getScriptProperties(), today = Utilities.formatDate(new Date(), 'Asia/Kolkata', 'yyyy-MM-dd');
  if (props.getProperty('FH_MAIL_DAY') === today) return;
  try {
    MailApp.sendEmail({
      to: Session.getEffectiveUser().getEmail(),
      subject: '⚠️ Fund holdings: ' + R.problems.length + ' to look at (' + fhLabel_(target) + ')',
      body: 'The monthly fund holdings job needs a look:\n\n- ' + R.problems.slice(0, 40).join('\n- ') +
        (R.problems.length > 40 ? '\n- ... and ' + (R.problems.length - 40) + ' more' : '') +
        '\n\nDetails: the MF_Holdings_Log tab. Rules (URL format, codes): the MF_Holdings_Sources tab.\n' + ss.getUrl()
    });
    props.setProperty('FH_MAIL_DAY', today);
  } catch (e) { Logger.log('Fund holdings email not sent: ' + e.message); }
}

/* =============================== small helpers =============================== */

function fhFill_(fmt, m, code) {
  var name = FH_MONTHS[m.m - 1], dd = new Date(m.y, m.m, 0).getDate();
  var map = { YYYY: String(m.y), YY: String(m.y).slice(2), MM: ('0' + m.m).slice(-2), M: String(m.m), Month: name, MONTH: name.toUpperCase(),
    month: name.toLowerCase(), Mon: name.slice(0, 3), MON: name.slice(0, 3).toUpperCase(), mon: name.slice(0, 3).toLowerCase(), Mon4: name.length <= 4 ? name : name.slice(0, 3),
    DD: ('0' + dd).slice(-2), D: String(dd), Dth: dd + (dd === 31 ? 'st' : 'th'), CODE: code || '',
    FY: m.m >= 4 ? m.y + '-' + (m.y + 1) : (m.y - 1) + '-' + m.y };
  return String(fmt).replace(/\{([A-Za-z]+\d?)\}/g, function (all, k) { return Object.prototype.hasOwnProperty.call(map, k) ? map[k] : all; });
}

function fhMonthOf_(d) { var s = Utilities.formatDate(d, 'Asia/Kolkata', 'yyyy-MM'); return { y: Number(s.slice(0, 4)), m: Number(s.slice(5, 7)) }; }
function fhPrevMonth_(m) { return m.m === 1 ? { y: m.y - 1, m: 12 } : { y: m.y, m: m.m - 1 }; }
function fhKey_(m) { return m.y + '-' + ('0' + m.m).slice(-2); }
function fhParseKey_(k) { return { y: Number(String(k).slice(0, 4)), m: Number(String(k).slice(5, 7)) }; }
function fhLabel_(m) { return FH_MONTHS[m.m - 1].slice(0, 3) + ' ' + m.y; }
function fhMonthStr_(v) {
  if (Object.prototype.toString.call(v) === '[object Date]') return v.getFullYear() + '-' + ('0' + (v.getMonth() + 1)).slice(-2);
  var s = String(v || '').trim();
  return /^\d{4}-\d{2}$/.test(s) ? s : '';
}
function fhStr_(v) { return v === null || v === undefined ? '' : String(v).replace(/\s+/g, ' ').trim(); }
function fhNum_(v) {
  if (typeof v === 'number') return isFinite(v) ? v : null;
  if (typeof v !== 'string') return null;
  var s = v.replace(/[,\s$^#*~@\u20b9]/g, '').replace(/%$/, '');
  var neg = /^\(.*\)$/.test(s);
  if (neg) s = s.slice(1, -1);
  if (!/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(s)) return null;
  var n = parseFloat(s);
  return neg ? -n : n;
}
function fhRound_(v, d) { var f = Math.pow(10, d); return Math.round((Number(v) || 0) * f) / f; }
function fhEsc_(s) { return String(s).replace(/[.*+?^${}()|[\]\\\/]/g, '\\$&'); }
function fhAttr_(attrs, name) {
  var m = String(attrs).match(new RegExp('(?:^|\\s)' + fhEsc_(name) + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\')', 'i'));
  return m ? (m[1] !== undefined ? m[1] : m[2]) : '';
}
function fhXml_(s) {
  return String(s || '').replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi, function (all, e) {
    var l = e.toLowerCase();
    if (l === 'amp') return '&'; if (l === 'lt') return '<'; if (l === 'gt') return '>'; if (l === 'quot') return '"'; if (l === 'apos') return "'"; if (l === 'nbsp') return ' ';
    var n = l.charAt(1) === 'x' ? parseInt(l.slice(2), 16) : parseInt(l.slice(1), 10);
    return isNaN(n) ? all : String.fromCharCode(n);
  }).replace(/_x([0-9A-Fa-f]{4})_/g, function (all, h) { return String.fromCharCode(parseInt(h, 16)); });
}
function fhDecode_(u) { try { return decodeURI(u); } catch (e) { return u; } }
function fhCleanCode_(s) { return String(s || '').replace(/\s+/g, ' ').trim(); }
/** A file's name without folders, extension, month or date: the same scheme keeps the same code every month. With the
 *  month being read given, a month that is part of the scheme's own name stays ("Nifty SDL Sep 2027 Index Fund"): only the
 *  month being read, and any date written with its day, is taken out - or three such funds would share one code. */
function fhFileCode_(url, m) {
  // A short code in front of the name ("IN - Canara Robeco Infrastructure Fund") is dropped, unless what is left names no
  // scheme ("ZARBI - Monthly Portfolio", Zerodha): there the code is all that tells two files apart.
  var plain = fhFileCodeOf_(url, m, false);
  if (/[a-z]{3}/i.test(plain.replace(/\b(monthly|fortnightly|portfolios?|disclosures?|statement|report|holdings?|details?|schemes?|funds?|mutual|file|data|final|revised|sebi|format|month|end|all)\b/gi, ''))) return plain;
  return fhFileCodeOf_(url, m, true);
}
function fhFileCodeOf_(url, m, lead) {
  var base = fhDecode_(String(url).replace(/[?#].*$/, '')).replace(/^.*[\/]/, '').replace(/\.(xlsx|xls|zip)$/i, ''), kept = [];
  if (m) base = base.replace(/(^|[^a-z0-9])((jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s_.,'-]*(\d{4}))(?![a-z0-9])/gi, function (all, pre, date, mon, y, at, str) {
    var mo = FH_MONTHS.map(function (x) { return x.slice(0, 3).toLowerCase(); }).indexOf(mon.toLowerCase()) + 1;
    if ((Number(y) === m.y && mo === m.m) || /\d(st|nd|rd|th)?[\s_.-]*$/i.test(str.slice(0, at + pre.length)) || kept.length > 20) return all;
    kept.push(date);
    return pre + '\u0002' + String.fromCharCode(96 + kept.length) + '\u0003';
  });
  base = fhCleanTitle_(base.replace(/_+/g, ' ').replace(/(^|[^a-z0-9])\d{1,2}(st|nd|rd|th)?[\s.-]*(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s.,'-]*(\d{4}|\d{2})(?![a-z0-9])/gi, '$1')
      .replace(/(^|[^a-z0-9])(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s.-]*\d{1,2}(st|nd|rd|th)?[\s,.-]+\d{4}(?!\d)/gi, '$1'), lead)   // "Oct 31, 2026" (JM)
    .replace(/(^|\D)\d{1,2}(st|nd|rd|th)?[\s.-]\d{1,2}[\s.-](\d{4}|\d{2})(?!\d)/g, '$1')
    .replace(/(^|\D)\d{4}[\s.-]\d{1,2}[\s.-]\d{1,2}(?!\d)/g, '$1').replace(/(^|\D)\d{8,}(?!\d)/g, '$1')   // 31102026, or an upload stamp (Navi: 20261109185554)
    .replace(/(^|[^a-z0-9])\d{1,2}(st|nd|rd|th)(?![a-z0-9])/gi, '$1').replace(/[\s.-]*\bas[\s.-]*(on|at)\b[\s.-]*$/i, '')
    .replace(/\u0002([a-z])\u0003/g, function (x, c) { return kept[c.charCodeAt(0) - 97].replace(/_+/g, ' '); });
  return base.replace(/^[\s.,–—-]+|[\s.,–—-]+$/g, '').replace(/\s+/g, ' ').slice(0, 80) || 'file';
}
/** Runs fn, trying again twice (after 5 s, then 10 s) when Google says the spreadsheet service timed out or is busy. */
function fhRetry_(fn) {
  for (var i = 0; ; i++) {
    try { return fn(); } catch (e) {
      if (i >= 2 || !/timed out|service error|try again|internal error|unavailable/i.test(e && e.message || '')) throw e;
      Utilities.sleep(5000 * (i + 1));
    }
  }
}

function fhDeleteTriggers_(handler) {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === handler) ScriptApp.deleteTrigger(t); });
}
