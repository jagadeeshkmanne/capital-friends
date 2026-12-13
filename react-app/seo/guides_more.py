# Guides for the newer parts of Capital Friends (Dec 2026): fund insights and overlap, Need money, Income & expenses
# and Mutual fund NAV. Same shape as guides.py: plain English, how it works in the app, what each number means, questions.
# Facts mirror the app (src/utils/needMoney.js, budget.js, familyNav.js, pages/investments/mf/insights.jsx).
from guides import steps, table, TIP, NOTE, shot


def register_more(add):
    # ───────────────────────── fund insights and overlap ─────────────────────────
    add('mutual-fund-overlap', guide=True, nav='Fund insights and overlap', blurb='What your funds really hold: asset split, market caps, sectors, stocks and overlap.',
     title='Mutual Fund Overlap – See What Your Funds Really Hold',
     desc='See how much your mutual funds overlap, and your real equity, debt and gold split, market caps, sectors and top stocks, from each fund house\'s monthly portfolio.',
     h1='Fund insights: what your mutual funds really hold',
     lead='Five funds can hold the same twenty stocks. Insights opens every fund you own, using the portfolio each fund house publishes every month, and shows what your money really holds: the asset split, large, mid and small caps, sectors, stocks, fund houses, and which of your funds overlap.',
     body="""<h2 id="where">Where to find it</h2>
""" + steps(['Open <strong>Mutual Funds</strong> and choose the <strong>Insights</strong> tab.',
             'Pick a view: <strong>Journey, Asset class, Market cap, Sectors, Stocks, Fund houses</strong> or <strong>Overlap</strong>.',
             'Look at the whole family, one portfolio or one fund. The same views work at every level.']) + shot(
        'fund-overlap', 'The Overlap view in Capital Friends: two funds with 58% of their stock money in the same stocks',
        'A sample family: 58% of these two funds\' stock money is in the same stocks.') + """
<h2 id="views">The seven views</h2>
""" + table(['View', 'What it shows'], [
        ['Journey', 'Your value against the money you put in, with every purchase and sale.'],
        ['Asset class', 'Equity in India, equity abroad, debt, gold and silver, real estate and cash, counted from inside every fund.'],
        ['Market cap', 'Your stock money by AMFI\'s large, mid and small cap list. Foreign stocks are shown on their own.'],
        ['Sectors', 'The top 10 sectors of your stock money.'],
        ['Stocks', 'The companies you own through all your funds, added up.'],
        ['Fund houses', 'Your money by fund house.'],
        ['Overlap', 'Pairs of your funds that hold the same stocks, and what only one of them holds.']]) + """
<h2 id="overlap">How overlap is measured</h2>
<p>For two funds, the app adds up the money both put in the same companies, as a share of their stock money. When half or more of it is in the same stocks, the pair is shown under <strong>Much the same stocks</strong>. For each pair you see the biggest stocks both hold and what only one of them holds.</p>
""" + TIP('Two funds this alike do much the same job. What only one of them holds is what keeping both adds. This is information, not a buy or sell call.') + """
""" + shot('fund-asset', 'The Asset class view: equity in India, equity abroad, debt and gold across all funds', 'Asset class: where the money really is once every fund is opened up.') + """
<h2 id="data">Where the data comes from</h2>
<p>Every fund house publishes the full portfolio of each of its funds every month. The app uses the latest month each fund house has published, so one fund can be a month behind another, and it says which months it used and how many of your funds are covered. A fund of funds is looked through to the funds inside it. Your own holdings never leave your Google Sheet: the app downloads the public portfolios, nothing about you goes out.</p>
<h2 id="why">Why it matters</h2>
<ul><li><strong>Hidden concentration.</strong> A flexi cap, a large cap and an index fund often share their top ten stocks, so five funds can be one bet.</li>
<li><strong>The real asset split.</strong> A multi-asset or balanced advantage fund also holds debt and gold. Insights counts them where they really are.</li>
<li><strong>Market cap drift.</strong> A flexi cap fund can move between large and small companies. You see where your money is today, not what the fund\'s name suggests.</li></ul>
""" + NOTE('A new fund, or a fund house that has not published yet, may be missing for a month. The app shows which funds are covered.'),
     faq=[('How do I check mutual fund overlap?', 'Open Mutual Funds, then Insights, then Overlap in Capital Friends. It compares every pair of your funds from their latest monthly portfolios and shows the share of stock money in the same stocks. It is free.'),
          ('How much overlap is too much?', 'There is no fixed rule. When half or more of two funds\' stock money is in the same companies, the app shows them as much the same. Whether to keep both is your decision.'),
          ('Where do the portfolios come from?', 'From the monthly portfolio each fund house publishes. The app uses the latest month available for each fund house.'),
          ('Does it cover international funds and funds of funds?', 'Yes. Foreign stocks are shown as their own group, and a fund of funds is looked through to the funds it holds.'),
          ('Is this investment advice?', 'No. It shows what your funds hold. It never tells you to buy or sell.')],
     related=['mutual-fund-portfolio-tracker', 'portfolio-rebalancing', 'cams-cas-import', 'mutual-fund-nav'])

    # ───────────────────────── need money ─────────────────────────
    add('which-investment-to-sell-first', guide=True, nav='Need money: what to take out first', blurb='A sudden expense? Which investments to take out, in what order, and what it costs.',
     title='Need Money Urgently? Which Investment to Sell First (India)',
     desc='A sudden expense? See which investments to take out first, in what order and what it costs in tax, or how much you could borrow against funds and FDs instead.',
     h1='Need money? Which investment to take out first',
     lead='A hospital bill, a job loss, a down payment. When you need money quickly, selling the wrong thing can cost tax, an exit load, or a loss you never get back. Need money in Capital Friends works out which of your family\'s investments to take out, in what order and at what cost, using fixed rules on your own data.',
     body="""<h2 id="how">How it works</h2>
""" + steps(['Open <strong>Planning → Need money</strong> and type how much you need.',
             'The <strong>Plan</strong> tab shows only the places to take it from, in order: how much from each, what it costs and when it reaches your bank. A big amount is shared over your equity funds in proportion to their value, so no one fund is emptied and your mix stays the same. Tap an amount to change it, and the rest comes from the next places.',
             '<strong>Not used, and why</strong> gives one line for each kind of investment the plan did not use (mutual funds, stocks, FDs, EPF and PPF, gold) with its reason. For example, in a good market FDs come last, because breaking one early cuts its interest.',
             'Switch to <strong>Borrow against it</strong> to see a loan against your funds or FDs instead, so your money stays invested.']) + shot(
        'need-money', 'Need money in Capital Friends: ₹5 lakh from a liquid fund and a part of each equity fund, with the tax and the borrow option',
        'A sample family that needs ₹5 lakh: the liquid fund first, then a part from each equity fund, when it reaches the bank and the tax.') + """
<h2 id="order">The order it follows</h2>
<p>Safe money always comes first. After that it depends on the market, judged by how far your own equity funds are below their all-time highs. Within 10% on average counts as a good market.</p>
""" + table(['Step', 'Good market', 'Market down'], [
        ['1', 'Cash in savings, and FDs that mature in the next few days', 'Cash in savings, and FDs that mature in the next few days'],
        ['2', 'Liquid, overnight and money market funds', 'Liquid, overnight and money market funds'],
        ['3', 'Arbitrage funds', 'Arbitrage funds'],
        ['4', 'Equity funds and stocks in profit: first the part above your target, then a part from each', 'Hybrid, multi-asset and debt funds'],
        ['5', 'Hybrid, multi-asset and debt funds', 'Breaking an FD early'],
        ['6', 'Breaking an FD early', 'Equity funds and stocks in profit, a part from each']]) + """
<p>In a good market growth pays, and the steady money is kept for bad times, the same idea as the <a href="/retirement-bucket-strategy/">retirement bucket refill</a>. In a fall the steady money pays, so equity gets time to recover.</p>
<h2 id="never">What it never uses</h2>
<ul><li><strong>Equity in a loss.</strong> Selling now would make the loss real, so it shows under Not used, and why.</li>
<li><strong>Lock-ins:</strong> EPF, PPF, NPS, VPF, Sukanya Samriddhi, tax-saver FDs, sovereign gold bonds, and ELSS units bought in the last 3 years.</li>
<li><strong>Property, gold and silver.</strong> Property can take months to sell, and gold moves with its own market.</li>
<li><strong>Money kept for a goal whose date is near</strong>, and money already used for a goal you closed.</li></ul>
<h2 id="cost">What it costs</h2>
<p>For each place the plan shows the gain that will be taxed and roughly when the money reaches your bank (a liquid fund the next day, most funds in 2–3 working days). If an FD that the plan does not use matures within a month, the page names it, because waiting for it costs nothing. Long-term gains on equity funds are tax-free up to ₹1.25 lakh a year for each person. After you take money out, import your next CAMS statement and the app updates itself.</p>
<h2 id="borrow">Or borrow instead</h2>
<p>Next to the plan the app shows how much you could borrow against your mutual funds and FDs, and the EMI over 12 months. Your investments stay invested and keep growing, which helps when the market is down or when you can repay soon. If you have added your <a href="/family-income-expense-tracker/">income and expenses</a>, it also says whether that EMI fits: your SIPs keep going and all EMIs stay within 40% of take-home.</p>
""" + NOTE('Need money is a plan, not an order. Nothing is sold and nothing changes in your sheet until you act on it yourself. The menu shows it only when your family has money that can be taken out quickly.'),
     faq=[('Which investment should I sell first in an emergency?', 'Usually cash and maturing FDs, then liquid and arbitrage funds. After that it depends on the market: equity in profit when markets are near their highs, hybrid and debt funds when they are down. Capital Friends works this out on your own holdings.'),
          ('Should I break an FD or redeem a mutual fund?', 'Breaking an FD early costs a penalty on the interest. A liquid or arbitrage fund usually costs less. The app puts breaking an FD after these funds, and shows the cost of each step.'),
          ('Will it sell anything for me?', 'No. It only shows a plan. You redeem through your fund house, broker or bank yourself.'),
          ('Is borrowing against mutual funds better than selling?', 'It can be when the market is down or when you can repay soon, because your funds stay invested. It costs interest, so the app shows the EMI and whether it fits your budget.'),
          ('Why is my EPF or PPF not used?', 'They are locked in and pay out on their own rules, so the app never counts them as quick money.')],
     related=['family-income-expense-tracker', 'retirement-bucket-strategy', 'emergency-fund-calculator', 'goal-based-investing'])

    # ───────────────────────── income & expenses ─────────────────────────
    add('family-income-expense-tracker', guide=True, nav='Income & expenses', blurb='Your monthly money in and out, so the emergency fund, retirement and EMIs use real numbers.',
     title='Family Income & Expense Tracker – Budget and EMI Check',
     desc='Add your family\'s take-home income and expenses once. The app fills in EMIs, premiums and SIPs, and works out your emergency fund and the EMI you can afford.',
     h1='Income and expenses: your family\'s money in and out each month',
     lead='Plans built on guesses go wrong quietly. Add what the family takes home and what it spends each month, once. Capital Friends fills in your EMIs, insurance premiums and SIPs from the other pages, and then uses the real numbers for the emergency fund, retirement spending and whether a new loan fits.',
     body="""<h2 id="add">Adding it</h2>
""" + steps(['Open <strong>Family &amp; accounts → Income &amp; expenses</strong>.',
             '<strong>Add income</strong>: salary, business profit, freelance or consulting, rent received, pension, interest and dividends, support from family. Give what reaches the bank, after tax. If it changes month to month, give a year\'s total and the app spreads it over 12 months.',
             '<strong>Add expense</strong>: groceries, rent, power and water, phone, maid and help, maintenance, fees, travel, medical, parents, eating out and other.',
             'Give school and college fees the last year you expect to pay them. They stop counting after that year on their own.']) + shot(
        'income-expenses', 'Income & expenses in Capital Friends: take-home, spending, EMIs and what is left over each month',
        'A sample family: take-home, spending, EMIs and what this means for their plans.') + """
<h2 id="filled">Filled in for you</h2>
<ul><li><strong>EMIs</strong> from your loans, each until its last month.</li>
<li><strong>Insurance premiums</strong> from your policies.</li>
<li><strong>Mutual fund SIPs</strong> found in your CAMS statement, and regular contributions from Other Investments.</li></ul>
<h2 id="means">What it tells you</h2>
""" + table(['You see', 'How it is worked out'], [
        ['Emergency fund', '6 months of spending, EMIs and premiums. A new Emergency fund goal starts from this number.'],
        ['After you retire', 'What carries on after retiring. School fees, term cover, work travel and loans that end before then are left out. A new Retirement goal starts from it.'],
        ['A new EMI that fits', 'The largest EMI that keeps your SIPs going and all EMIs within 40% of take-home.'],
        ['Left over', 'What remains each month after spending, EMIs and what you invest.']]) + """
""" + TIP('Saving now for college later is a Child Education goal, not an expense. Add college fees here only while you are paying them.') + """
<h2 id="private">Private</h2>
<p>Like everything else, it is saved in the Google Sheet in your own Drive. The app has no server that sees it.</p>""",
     faq=[('Do I need to track every expense?', 'No. Give monthly averages for the main heads. A rough but honest number is far better than none, and you can change it any time.'),
          ('Should I enter salary before or after tax?', 'After tax and after deductions: what actually reaches your bank account each month.'),
          ('How much EMI can I afford?', 'Capital Friends counts a new EMI as fitting when your SIPs can keep going and all your EMIs together stay within 40% of take-home pay. It shows the largest EMI that fits.'),
          ('How big should my emergency fund be?', 'The app uses 6 months of spending, EMIs and premiums. Single-income families or business owners may want 9–12 months. Try the <a href="/emergency-fund-calculator/">emergency fund calculator</a>.'),
          ('What happens when school fees end?', 'Give each fee the last year you expect to pay it. From the next year it no longer counts.')],
     related=['which-investment-to-sell-first', 'goal-based-investing', 'emergency-fund-calculator', 'family-net-worth-tracker'])

    # ───────────────────────── mutual fund NAV ─────────────────────────
    add('mutual-fund-nav', guide=True, nav='Performance vs index', blurb='Your funds followed like one fund, against Nifty 50, Nifty 500, Midcap 150 and Smallcap 250.',
     title='Mutual Fund Portfolio Performance vs Nifty – Your NAV',
     desc='Your own NAV for all your mutual funds, against Nifty 50, Nifty 500, Midcap 150 and Smallcap 250 over the same dates, with rolling returns. Free.',
     h1='Mutual fund performance: your own NAV against the index',
     lead='Your portfolio\'s value goes up every time a SIP goes in, so it never shows how your funds really did. A mutual fund solves this with a NAV: new money buys units, and only the market moves the price. Capital Friends gives all your family\'s funds one NAV like that, worked out from your CAMS statement, and puts it against the index over the same dates.',
     body="""<h2 id="how">How it works</h2>
<p>It starts at 10 on the day of your first purchase. Money you put in buys units at that day\'s NAV, and money you take out sells units. So a SIP or a withdrawal changes the number of units, never the NAV. Only the market moves it.</p>
""" + table(['Every day', 'Rule'], [
        ['NAV', '(value today − new money today) ÷ units yesterday'],
        ['Units', 'units yesterday + new money today ÷ NAV today'],
        ['Value', 'units × NAV, the same as your funds\' value']]) + shot(
        'mf-nav', 'Mutual fund NAV in Capital Friends: all the family\'s funds followed like one fund, with the change over every period',
        'A sample family\'s funds as one NAV, in Mutual Funds → Performance.') + """
<h2 id="where">Where to find it</h2>
<p>Open <strong>Mutual Funds → Performance</strong>, for all your portfolios together or inside any one portfolio. The NAV also sits in the summary card at the top, after CAGR, and the line under it shows where you stand among the four indexes: a green dot is an index you beat, a rose one beat you, with <strong>Beat 2 of 4</strong> beside it. In Performance you see:</p>
<ul><li><strong>The NAV and its line</strong> for 1 week up to all the years, following your finger or the mouse, with the change of every period on its button.</li>
<li><strong>Against the index</strong>: Nifty 50, Nifty 500, Midcap 150 and Smallcap 250 over the same dates, and whether you are ahead or behind each one. Tap one to draw it on the chart.</li>
<li><strong>Rolling returns</strong>: every 1, 2, 3, 5, 7 or 10-year stretch of your NAV, the worst, average and best, against the same stretches of each index, and how often you were ahead.</li>
<li><strong>What stands out</strong>: the highest NAV and how far below it you are, the biggest fall and when it recovered, and the best and worst years.</li>
<li><strong>Which number to look at</strong>: the NAV, XIRR and total profit side by side, with what each one is for.</li>
<li><strong>Year by year</strong>: the NAV at each year\'s end, the change and the money that went in. Tap a year to see its months.</li></ul>
""" + TIP('If an index has beaten your NAV over several years, simpler choices would have done the job. Each index is followed through a low-cost index fund, so its costs count, as yours do.') + """
<h2 id="why">Why only mutual funds</h2>
<p>Every purchase, SIP, switch and sale is in your CAMS statement with its date, units and price, and AMFI publishes every fund\'s NAV for every day. So the NAV can be worked out exactly, for any day, and a statement imported late fixes the whole line.</p>
<p>Stocks, gold, FDs, EPF and property do not have that: their values are typed in, or recorded once a day, so new money and growth cannot be told apart reliably. They still count in your <a href="/family-net-worth-tracker/">net worth on Home</a>.</p>
<h2 id="xirr">NAV and XIRR</h2>
<p>The NAV answers \"how did my funds do?\", whatever you put in and when. XIRR answers \"what did my money earn?\", counting when each SIP went in. Both are on the Mutual Funds page; see the <a href="/xirr-calculator/">XIRR calculator</a> for how XIRR works.</p>""",
     faq=[('Why does my NAV start at 10?', 'Like a new mutual fund, it starts at 10 on the day of your first purchase. A NAV of 24 means every rupee from that day has become 2.4 rupees.'),
          ('Does a big SIP or a withdrawal change the NAV?', 'No. New money buys units and withdrawals sell units at that day\'s NAV, so the NAV stays the same.'),
          ('Why are stocks, gold and EPF not in it?', 'Their values are typed in by hand or recorded once a day, so the app cannot tell new money from growth exactly. Mutual funds have every transaction with its date in your CAMS statement, so their NAV is exact.'),
          ('How is this different from XIRR?', 'XIRR gives one yearly rate for money that came in at different times. The NAV gives a daily price you can compare over any period, and with an index fund. The app shows both.'),
          ('How does the app compare it with the index?', 'Over the same dates as your NAV, through low-cost index funds\' daily NAVs: Nifty 50, Nifty 500, Midcap 150 and Smallcap 250. Index funds include dividends and their small costs, like your funds, so the comparison is fair. Three of them began in September 2019; before that they are compared from then.'),
          ('Is the index number an XIRR?', 'No. It is the index\'s growth a year over the same dates as your NAV, which is also a yearly growth from your first day. That compares like with like: how good your fund choices were, whatever you put in and when. XIRR is a separate number that also counts when each rupee went in.'),
          ('What are rolling returns?', 'Every stretch of the length you pick, say every 3-year period, one starting on each day. The app shows your worst, average and best stretch next to each index\'s, and how often you were ahead. One lucky start date can flatter a single return; rolling returns show the whole picture.'),
          ('What if a fund\'s daily NAVs do not load?', 'The app downloads each fund\'s daily NAVs from AMFI\'s history, through its own server. If a fund\'s NAVs are missing, the page names the fund and uses its buy and sell prices for those days until they load; it tries again by itself.')],
     related=['mutual-fund-portfolio-tracker', 'mutual-fund-overlap', 'xirr-calculator', 'cams-cas-import'])


def register_sheets(add):
    """Two Learn pages for the many people who search for a spreadsheet: what a sheet does, where it breaks, and the
    Capital Friends way (it is a Google Sheet in your own Drive, filled and updated for you)."""
    # ───────────────────────── mutual fund tracker in Google Sheets ─────────────────────────
    add('mutual-fund-tracker-google-sheet', guide=True, nav='Mutual fund tracker in Google Sheets', blurb='Track funds in a sheet without the formulas: your own Google Sheet, filled from your CAMS statement.',
     title='Mutual Fund Tracker in Google Sheets – No Formulas (India)',
     desc='A mutual fund portfolio tracker that is a Google Sheet in your own Drive, filled from your CAMS statement. NAVs, XIRR and SIPs update by themselves. Free.',
     h1='Mutual fund tracker in Google Sheets, without the formulas',
     lead='Many Indian investors track their funds in Excel or Google Sheets: a row for every purchase, a NAV pulled in each day, an XIRR formula at the bottom. It works until a switch, a dividend or a second family member breaks it. Capital Friends keeps the part people like, a sheet in their own Drive, and fills and updates it for them.',
     body="""<h2 id="sheet">What a fund-tracking sheet usually has</h2>
""" + table(['Column', 'What goes in it', 'The hard part'], [
        ['Date, fund, amount, units', 'One row per purchase, SIP instalment or sale', 'Typing every SIP, every month, for every member'],
        ['NAV today', 'The latest NAV of each fund', 'Pulling AMFI\'s NAV file in every day, and fixing it when a fund is renamed'],
        ['Value and gain', 'Units × NAV, minus what you paid', 'Switches look like new money; dividends and STPs confuse the totals'],
        ['XIRR', '=XIRR() over the dates and amounts', 'One formula per fund, per portfolio and for the family']]) + """
<h2 id="breaks">Where the spreadsheet breaks</h2>
<ul><li><strong>Switches and STPs</strong> are counted as fresh money, so your invested amount and returns go wrong.</li>
<li><strong>Every family member</strong> means another tab and another set of formulas; minor accounts get lost.</li>
<li><strong>Daily prices</strong> need a script or a manual paste, and an all-time high for each fund needs a history you rarely keep.</li>
<li><strong>Nobody else can read it</strong>, so if something happens to you the family has a file full of formulas.</li></ul>
<h2 id="cf">The Capital Friends way: your own sheet, filled for you</h2>
""" + steps(['Sign in with Google. The app makes one Google Sheet in <strong>your own Drive</strong>. There is no Capital Friends server holding your data.',
             'Import each member\'s <a href="/cams-cas-import/">CAMS statement</a>. Every purchase, SIP, switch, STP, dividend and sale lands in the sheet with its real date, and switches are not counted as new money.',
             'NAVs, all-time highs and the below-high alerts update every day on their own, inside your Google account.',
             'XIRR and CAGR appear for every fund, every portfolio and the whole family, with <a href="/mutual-fund-overlap/">fund insights and overlap</a> on top.',
             'The sheet stays yours: open it in Google Sheets, or download it as Excel any time.']) + shot(
        'mf-portfolio', 'The Mutual Funds page in Capital Friends: value, profit, XIRR and CAGR for a sample family', 'What the app shows from the sheet: value, profit, XIRR and CAGR for a sample family.') + """
""" + table(['', 'Your own spreadsheet', 'Capital Friends'], [
        ['Where the data lives', 'Your Drive', 'Your Drive (a Google Sheet the app made for you)'],
        ['Getting transactions in', 'Typed by hand', 'From your CAMS statement, every transaction'],
        ['Daily NAV', 'A script or a paste', 'Automatic, every day'],
        ['XIRR per fund and family', 'One formula each', 'Automatic'],
        ['Family members', 'One tab each, by hand', 'Every member, one total'],
        ['Cost', 'Free', 'Free and open source']]) + """
""" + TIP('Prefer to keep your own sheet as well? Keep it. Capital Friends reads only the sheet it created, and never touches your other files.'),
     faq=[('Is there a free mutual fund tracker in Google Sheets?', 'Yes. Capital Friends is free and open source, and it keeps your portfolio in a Google Sheet in your own Drive, filled from your CAMS statement instead of by hand.'),
          ('Can I download my portfolio as Excel?', 'Yes. The sheet is yours, so you can open it in Google Sheets or download it as Excel from Google Sheets any time.'),
          ('How do I get daily NAVs into a sheet?', 'In your own sheet you would import AMFI\'s daily NAV file with a script. In Capital Friends the daily update does it for you, inside your Google account.'),
          ('Does it work for my whole family?', 'Yes. Import one CAMS statement per member; each member\'s funds and the family total show up separately and together.'),
          ('Can the app see my other files?', 'No. It works only with the sheet it created. Your other Drive files stay private.')],
     related=['mutual-fund-portfolio-tracker', 'cams-cas-import', 'your-data-in-your-google-drive', 'net-worth-tracker-spreadsheet'])

    # ───────────────────────── net worth tracker spreadsheet ─────────────────────────
    add('net-worth-tracker-spreadsheet', guide=True, nav='Net worth tracker spreadsheet', blurb='What to list, how to value it the Indian way, and a sheet that fills and updates itself.',
     title='Net Worth Tracker Spreadsheet for Indian Families (Free)',
     desc='Track family net worth in a spreadsheet: what to list, how to value each asset the Indian way, and a free Google Sheet in your Drive that updates itself.',
     h1='Net worth tracker spreadsheet for Indian families',
     lead='A net worth sheet is the simplest money habit there is: everything the family owns, minus everything it owes, once a month. Here is what to put in it, how to value each thing the Indian way, and how Capital Friends gives you the same sheet, in your own Drive, filled and updated for you.',
     body="""<h2 id="list">What goes in a family net worth sheet</h2>
""" + table(['Row', 'How to value it'], [
        ['Bank balances', 'Today\'s balance, every account of every member'],
        ['Mutual funds', 'Units × the latest NAV'],
        ['Stocks', 'Quantity × today\'s price'],
        ['FDs', 'Principal plus the interest built up so far'],
        ['EPF, PPF, NPS', 'The latest balance, plus the interest built up this year'],
        ['Gold and silver', 'Grams × today\'s rate, not what you paid'],
        ['Property', 'A careful market value, not the price you hope for'],
        ['Loans (minus)', 'What is still owed on the home loan, car loan, personal loan and credit cards']]) + """
<p>Net worth is the total of the first seven rows minus the last. Term insurance is not an asset; it pays only if the earner dies, so it goes in your insurance list, not in net worth.</p>
<h2 id="hard">Where a sheet gets hard</h2>
<ul><li><strong>Prices go stale.</strong> Every month someone has to update NAVs, share prices, the gold rate and the EPF balance.</li>
<li><strong>Several people.</strong> Parents, spouse and children each need their own rows, and the totals need to add up.</li>
<li><strong>It hides your returns.</strong> Net worth rises every time you add money, so the sheet never says how your investments did. Capital Friends shows the real return with XIRR and a <a href="/mutual-fund-nav/">mutual fund NAV</a>.</li></ul>
<h2 id="cf">The Capital Friends way</h2>
""" + steps(['Sign in with Google. The app makes one Google Sheet in <strong>your own Drive</strong>.',
             'Add the family and their accounts, import each member\'s CAMS statement for mutual funds, and add stocks, FDs, EPF, PPF, gold by grams, property and loans.',
             'Prices update by themselves every day: fund NAVs, share prices, and gold and silver rates. FDs, EPF and PPF add their interest as it builds up.',
             '<strong>Home</strong> shows net worth, assets and loans for the family and for each member, and the daily family email carries the summary.']) + shot(
        'home', 'Home in Capital Friends: family net worth, total assets and loans for a sample family', 'Home for a sample family: net worth, assets, loans and the split across every kind of asset.') + """
""" + TIP('Just want a one-time number? The <a href="/net-worth-calculator/">net worth calculator</a> adds it up in a minute, no sign-in.'),
     faq=[('Is there a free net worth tracker sheet for India?', 'Yes. Capital Friends is free and open source and keeps your family\'s net worth in a Google Sheet in your own Drive, with prices updated every day.'),
          ('How often should I update my net worth?', 'Once a month is plenty. In Capital Friends prices update daily on their own; you only import a fresh CAMS statement now and then and update balances you type in.'),
          ('Should my house count in net worth?', 'Yes, at a careful market value, with its home loan as a minus. But you live in it, so it does not pay for retirement; goals use your investments instead.'),
          ('Excel or Google Sheets?', 'Either works for a sheet you fill yourself. Capital Friends uses Google Sheets because it lives in your Drive, works on the phone, and can update itself every day.'),
          ('Can my spouse see it too?', 'Yes. Share the sheet with them, and choose who gets the daily family email.')],
     related=['family-net-worth-tracker', 'net-worth-calculator', 'mutual-fund-nav', 'mutual-fund-tracker-google-sheet'])
