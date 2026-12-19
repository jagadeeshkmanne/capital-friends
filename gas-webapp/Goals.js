/**
 * ============================================================================
 * GOALS.GS - Goals Management Functions for Capital Friends V2
 * ============================================================================
 * Handles goal planning, calculation, and portfolio mapping
 */

// ============================================================================
// GOAL CRUD OPERATIONS
// ============================================================================

/**
 * Get all active goals
 */
/** A goal's inflation (0.06 = 6%): a blank means the 6% default, but 0% is a choice and stays 0. */
function inflationOr6_(v) {
  if (v === null || v === undefined || v === '') return 0.06;
  var n = Number(v);
  return isFinite(n) && n >= 0 ? n : 0.06;
}

function getAllGoals() {
  Logger.log('=== getAllGoals called ===');

  const sheet = getSheet('Goals');
  if (!sheet) {
    Logger.log('ERROR: Goals sheet not found!');
    return [];
  }
  Logger.log('Goals sheet found');

  // Find the last row with actual data in column A (Goal ID)
  const dataRange = sheet.getRange('A3:A').getValues();
  Logger.log('Data range A3:A has ' + dataRange.length + ' rows');

  let lastDataRow = 2; // Start from header row
  for (let i = 0; i < dataRange.length; i++) {
    if (dataRange[i][0]) { // If there's a Goal ID
      lastDataRow = i + 3; // +3 because data starts at row 3
      Logger.log('Found data in row ' + lastDataRow + ': ' + dataRange[i][0]);
    }
  }
  Logger.log('Last data row: ' + lastDataRow);

  // If no goals exist, return empty array
  if (lastDataRow < 3) {
    Logger.log('No goals found (lastDataRow < 3)');
    return [];
  }

  // Read only rows that have data
  const numRows = lastDataRow - 2; // Number of rows from row 3 to lastDataRow
  Logger.log('Reading ' + numRows + ' rows starting from row 3');

  const data = sheet.getRange(3, 1, numRows, 24).getValues();
  const goals = [];

  data.forEach((row, index) => {
    if (row[0]) { // If Goal ID exists
      Logger.log('Processing row ' + (index + 3) + ': Goal ID = ' + row[0]);

      // Serialize dates to ISO strings for proper client-side JSON handling
      // Handle both Date objects AND string dates (in case editGoal wrote a string)
      let targetDate, createdDate, dobString;
      try {
        if (row[5] instanceof Date) {
          targetDate = row[5].toISOString();
        } else if (row[5]) {
          targetDate = new Date(row[5]).toISOString();
        } else {
          targetDate = new Date().toISOString();
        }
      } catch (e) {
        Logger.log('Error parsing targetDate for row ' + (index + 3) + ': ' + e);
        targetDate = new Date().toISOString();
      }

      try {
        if (row[11] instanceof Date) {
          createdDate = row[11].toISOString();
        } else if (row[11]) {
          createdDate = new Date(row[11]).toISOString();
        } else {
          createdDate = new Date().toISOString();
        }
      } catch (e) {
        Logger.log('Error parsing createdDate for row ' + (index + 3) + ': ' + e);
        createdDate = new Date().toISOString();
      }

      try {
        if (row[23] instanceof Date) {
          dobString = row[23].toISOString();
        } else if (row[23]) {
          dobString = new Date(row[23]).toISOString();
        } else {
          dobString = null;
        }
      } catch (e) {
        dobString = null;
      }

      goals.push({
        goalId: row[0],                     // A
        goalType: row[1],                   // B
        goalName: row[2],                   // C
        familyMemberId: '',                 // Not stored separately — resolved via familyMemberName
        familyMemberName: row[3],           // D (React field name)
        targetAmount: Number(row[4]) || 0,  // E (inflated future value)
        targetDate: targetDate,             // F (serialized)
        monthlyInvestment: Number(row[6]) || 0,  // G (React: monthlyInvestment)
        lumpsumNeeded: Number(row[7]) || 0,      // H
        currentValue: Number(row[8]) || 0,       // I (React: currentValue)
        gapAmount: Number(row[9]) || 0,          // J
        progressPercent: Number(row[10]) || 0,   // K
        createdDate: createdDate,           // L (serialized)
        priority: row[12] || 'Medium',      // M
        status: row[13] || 'Behind',        // N
        isActive: Boolean(row[14]),         // O
        notes: row[15] || '',               // P
        expectedInflation: inflationOr6_(row[16]),   // Q (hidden): 0% is kept, only a blank is 6%
        expectedCAGR: Number(row[17]) || 0.12,       // R (hidden)
        monthlyExpenses: Number(row[18]) || null,    // S (for Retirement/Emergency Fund)
        emergencyMonths: Number(row[19]) || null,    // T (for Emergency Fund)
        lumpsumInvested: Number(row[20]) || null,    // U (user's committed lumpsum)
        initialCost: Number(row[21]) || null,        // V (today's cost for non-Retirement/Emergency goals)
        retirementAge: Number(row[22]) || null,      // W (Retirement Age)
        dob: dobString                               // X (Date of Birth)
      });
    }
  });

  Logger.log('Returning ' + goals.length + ' goals');
  return goals;
}

/**
 * Get all goals with their portfolio mappings (for dashboard)
 */
function getAllGoalsWithMappings() {
  try {
    Logger.log('=== getAllGoalsWithMappings called ===');

    const goals = getAllGoals();
    Logger.log('getAllGoals returned: ' + (goals ? goals.length : 'null') + ' goals');

    if (!goals || goals.length === 0) {
      Logger.log('No goals found, returning empty array');
      return [];
    }

    // Serialize goals to ensure Date objects are converted to strings
    const serializedGoals = goals.map(goal => {
      Logger.log('Processing goal: ' + goal.goalId + ' - ' + goal.goalName);

      // Get portfolio mappings for this goal
      const portfolioMappings = getGoalPortfolioMappings(goal.goalId) || [];
      Logger.log('Found ' + portfolioMappings.length + ' portfolio mappings');

      // getAllGoals() already returns dates as ISO strings, so just pass them through
      return {
        goalId: goal.goalId,
        goalType: goal.goalType,
        goalName: goal.goalName,
        familyMemberName: goal.familyMemberName,
        targetAmount: Number(goal.targetAmount) || 0,
        targetDate: goal.targetDate || new Date().toISOString(),
        monthlyInvestment: Number(goal.monthlyInvestment) || 0,
        lumpsumNeeded: Number(goal.lumpsumNeeded) || 0,
        currentValue: Number(goal.currentValue) || 0,
        gapAmount: Number(goal.gapAmount) || 0,
        progressPercent: Number(goal.progressPercent) || 0,
        createdDate: goal.createdDate || new Date().toISOString(),
        priority: goal.priority || 'Medium',
        status: goal.status || 'Behind',
        isActive: Boolean(goal.isActive),
        notes: goal.notes || '',
        expectedInflation: inflationOr6_(goal.expectedInflation),
        expectedCAGR: Number(goal.expectedCAGR) || 0.12,
        monthlyExpenses: goal.monthlyExpenses || null,
        emergencyMonths: goal.emergencyMonths || null,
        lumpsumInvested: goal.lumpsumInvested || null,
        portfolioMappings: portfolioMappings
      };
    });

    Logger.log('Returning ' + serializedGoals.length + ' serialized goals');
    return serializedGoals;
  } catch (error) {
    Logger.log('ERROR in getAllGoalsWithMappings: ' + error.toString());
    Logger.log('Error stack: ' + error.stack);
    return [];
  }
}

/**
 * Get goal by ID
 */
function getGoalById(goalId) {
  const goals = getAllGoals();
  return goals.find(g => g.goalId === goalId);
}

/**
 * Create multiple goals (for Goal Planner wizard)
 */
function createMultipleGoals(formData) {
  const results = [];

  // Handle the formData object format from GoalPlanner.html
  // formData = { age: 30, goals: { house: {...}, education: {...} } }
  const goalsObject = formData.goals || formData;

  // Convert goals object to array and process each goal
  Object.keys(goalsObject).forEach(goalKey => {
    const goalData = goalsObject[goalKey];

    // Map goal types
    const goalTypeMap = {
      'emergency': 'Emergency Fund',
      'retirement': 'Retirement',
      'house': 'House Purchase',
      'education': 'Child Education',
      'marriage': 'Child Marriage',
      'car': 'Car Purchase',
      'vacation': 'Vacation'
    };

    // Determine goal type and name
    let goalType = goalTypeMap[goalKey] || 'Custom';
    let goalName = goalData.name || goalTypeMap[goalKey] || 'Custom Goal';

    // goalData.year is always the target year (e.g., 2043, 2032) from frontend
    // Create target date as December 31st of that year
    const targetDate = new Date(goalData.year, 11, 31); // December 31st of target year

    // Prepare goal data for addGoal function
    const goalToAdd = {
      goalType: goalType,
      goalName: goalName,
      familyMember: goalData.familyMember || 'Self',
      currentCost: goalData.currentCost || null,  // New field for current cost
      targetAmount: goalData.amount,
      targetDate: targetDate,
      expectedInflation: goalData.inflation,
      expectedCAGR: goalData.cagr,
      priority: goalData.priority || 'Medium',
      notes: goalData.notes || '',
      isRetirement: goalData.isRetirement || false,  // Flag for retirement goals
      monthlyExpenses: goalData.monthlyExpenses || null,  // Monthly expenses for Retirement/Emergency Fund
      emergencyMonths: goalData.emergencyMonths || null,  // Emergency months for Emergency Fund
      lumpsumInvested: goalData.lumpsumInvested || 0       // Lumpsum user plans to invest now
    };

    const result = addGoal(goalToAdd);
    results.push(result);
  });

  // Return success summary
  const successCount = results.filter(r => r.success).length;
  const failCount = results.filter(r => !r.success).length;

  if (successCount > 0 && failCount === 0) {
    return {
      success: true,
      message: `Created ${successCount} goal(s) successfully!`,
      results: results
    };
  } else if (successCount > 0 && failCount > 0) {
    return {
      success: true,
      message: `Created ${successCount} goal(s), but ${failCount} failed.`,
      results: results
    };
  } else {
    return {
      success: false,
      message: 'Failed to create goals.',
      results: results
    };
  }
}

/**
 * Add new goal
 */
function addGoal(goalData) {
  try {
    const sheet = getSheet('Goals');
    if (!sheet) {
      return { success: false, error: 'Goals sheet not found' };
    }

    // Generate Goal ID
    // Find the last row with data in column A (Goal ID column)
    const dataRange = sheet.getRange('A3:A').getValues();
    let lastDataRow = 2; // Start from header row
    for (let i = 0; i < dataRange.length; i++) {
      if (dataRange[i][0]) { // If there's a Goal ID
        lastDataRow = i + 3; // +3 because data starts at row 3
      }
    }

    const goalId = generateGoalId(lastDataRow);

    // Calculate years to go
    const yearsToGo = calculateYearsToGo(goalData.targetDate);

    // NEW SIMPLIFIED STRUCTURE:
    // Column E: Target Amount - ALWAYS inflated future value (what you need to save)
    // We removed "Amount Today" column to avoid confusion

    // The frontend always sends targetAmount as the already inflated future value
    const inflationAdjustedTarget = goalData.targetAmount;

    const lumpsumInvested = goalData.lumpsumInvested || 0;

    // Insert row after the last data row
    const newRow = lastDataRow + 1;

    // Prepare row data - static values only (formulas set separately)
    // F (Target Date) written separately via setValue to ensure proper Date type
    const rowData = [
      goalId,                                    // A: Goal ID
      goalData.goalType || '',                   // B: Goal Type
      goalData.goalName || '',                   // C: Goal Name
      goalData.familyMember || 'Self',           // D: Family Member
      inflationAdjustedTarget,                   // E: Target Amount (inflated future value)
      '',                                        // F: placeholder (date set below)
      0,                                         // G: placeholder (formula below)
      0,                                         // H: placeholder (formula below)
      0,                                         // I: placeholder (formula below)
      0,                                         // J: placeholder (formula below)
      0,                                         // K: placeholder (formula below)
      new Date(),                                // L: Created Date
      goalData.priority || 'Medium',             // M: Priority
      '',                                        // N: placeholder (formula below)
      true,                                      // O: Is Active
      goalData.notes || '',                      // P: Notes
      inflationOr6_(goalData.expectedInflation), // Q: Expected Inflation (hidden, default 6%; 0% is kept)
      goalData.expectedCAGR || 0.12,             // R: Expected CAGR (hidden, default 12%)
      goalData.monthlyExpenses || null,          // S: Monthly Expenses (for Retirement/Emergency Fund)
      goalData.emergencyMonths || null,          // T: Emergency Months (for Emergency Fund)
      lumpsumInvested || null,                   // U: Lumpsum Invested (user's committed lumpsum)
      goalData.initialCost || null,              // V: Initial (today's) cost for non-Retirement/Emergency goals
      goalData.retirementAge || null,            // W: Retirement Age
      goalData.dob ? parseSheetDate(goalData.dob) : null // X: Date of Birth
    ];

    sheet.getRange(newRow, 1, 1, rowData.length).setValues([rowData]);
    // Write target date separately to ensure it's stored as a Date, not text
    sheet.getRange(newRow, 6).setValue(parseSheetDate(goalData.targetDate));

    // Set LIVE FORMULAS for calculated columns (auto-update when portfolio values change)
    setGoalFormulas(sheet, newRow);
    
    // Force spreadsheet to evaluate formulas before returning so that immediate fetch gets correct values
    flushSheets_();

    // Format the new row
    applyDataRowFormatting(sheet, newRow, newRow, 24);

    log(`Goal added: ${goalId} - ${goalData.goalName}`);

    return {
      success: true,
      goalId: goalId,
      message: `Goal "${goalData.goalName}" created successfully!`
    };

  } catch (error) {
    log('Error adding goal: ' + error.message);
    return {
      success: false,
      error: error.message
    };
  }
}

/**
 * Edit existing goal
 */
function editGoal(goalId, goalData) {
  try {
    const sheet = getSheet('Goals');
    if (!sheet) {
      return { success: false, error: 'Goals sheet not found' };
    }

    // Find row with this Goal ID
    const data = sheet.getRange(3, 1, sheet.getLastRow() - 2, 1).getValues();
    let rowIndex = -1;

    for (let i = 0; i < data.length; i++) {
      if (data[i][0] === goalId) {
        rowIndex = i + 3; // +3 because data starts at row 3
        break;
      }
    }

    if (rowIndex === -1) {
      return { success: false, error: 'Goal not found' };
    }

    // goalData.targetAmount from EditGoal form is ALREADY the inflation-adjusted future value
    const inflationAdjustedTarget = goalData.targetAmount;

    // Get original created date (don't change it) - Column L
    const createdDate = sheet.getRange(rowIndex, 12).getValue();

    // Write static columns only (A-F, L-U) — skip formula columns G,H,I,J,K,N
    // A-E: Core goal data (without date)
    sheet.getRange(rowIndex, 1, 1, 5).setValues([[
      goalId,                                    // A: Goal ID (unchanged)
      goalData.goalType || '',                   // B: Goal Type
      goalData.goalName || '',                   // C: Goal Name
      goalData.familyMember || 'Self',           // D: Family Member
      inflationAdjustedTarget                    // E: Target Amount
    ]]);
    // F: Target Date — written separately via setValue to ensure proper Date type
    // setValues with mixed types can serialize Dates as strings
    sheet.getRange(rowIndex, 6).setValue(parseSheetDate(goalData.targetDate));

    // L-M: Metadata
    sheet.getRange(rowIndex, 12, 1, 2).setValues([[
      createdDate || new Date(),                 // L: Created Date (keep original)
      goalData.priority || 'Medium'              // M: Priority
    ]]);

    // O-X: Flags and hidden columns
    sheet.getRange(rowIndex, 15, 1, 10).setValues([[
      goalData.isActive !== undefined ? goalData.isActive : true, // O: Is Active
      goalData.notes || '',                      // P: Notes
      inflationOr6_(goalData.expectedInflation), // Q: Expected Inflation (0% is kept)
      goalData.expectedCAGR || 0.12,             // R: Expected CAGR
      goalData.monthlyExpenses || null,          // S: Monthly Expenses
      goalData.emergencyMonths || null,          // T: Emergency Months
      goalData.lumpsumInvested || null,          // U: Lumpsum Invested
      goalData.initialCost || null,              // V: Initial (today's) cost
      goalData.retirementAge || null,            // W: Retirement Age
      goalData.dob ? parseSheetDate(goalData.dob) : null // X: Date of Birth
    ]]);

    // Re-write live formulas for calculated columns (G, H, I, J, K, N)
    // These may need updating if E, F, or R changed
    setGoalFormulas(sheet, rowIndex);
    
    // Force spreadsheet to evaluate formulas before returning so that immediate fetch gets correct values
    flushSheets_();

    log(`Goal edited: ${goalId} - ${goalData.goalName}`);

    return {
      success: true,
      message: `Goal "${goalData.goalName}" updated successfully!`
    };

  } catch (error) {
    log('Error editing goal: ' + error.message);
    return {
      success: false,
      error: error.message
    };
  }
}

/**
 * Mark goal as achieved
 */
function markGoalAsAchieved(goalId) {
  try {
    const sheet = getSheet('Goals');
    if (!sheet) {
      return { success: false, error: 'Goals sheet not found' };
    }

    // Find row with this Goal ID
    const data = sheet.getRange(3, 1, sheet.getLastRow() - 2, 18).getValues();
    let rowIndex = -1;
    let goalData = null;

    for (let i = 0; i < data.length; i++) {
      if (data[i][0] === goalId) {
        rowIndex = i + 3;
        goalData = data[i];
        break;
      }
    }

    if (rowIndex === -1) {
      return { success: false, error: 'Goal not found' };
    }

    // Update status to Achieved (overrides formula for this row — intentional)
    sheet.getRange(rowIndex, 14).setValue('Achieved'); // Column N: Status

    log(`Goal marked as achieved: ${goalId}`);

    return {
      success: true,
      goalName: goalData[2],
      currentValue: goalData[8],  // Column I: Current Value (index 8)
      portfolioMappings: getGoalPortfolioMappings(goalId),
      message: 'Goal marked as achieved! 🎉'
    };

  } catch (error) {
    log('Error marking goal as achieved: ' + error.message);
    return {
      success: false,
      error: error.message
    };
  }
}

/**
 * Archive achieved goal (mark as inactive but keep data)
 */
function archiveGoal(goalId) {
  try {
    const sheet = getSheet('Goals');
    if (!sheet) {
      return { success: false, error: 'Goals sheet not found' };
    }

    // Find row with this Goal ID
    const data = sheet.getRange(3, 1, sheet.getLastRow() - 2, 1).getValues();
    let rowIndex = -1;

    for (let i = 0; i < data.length; i++) {
      if (data[i][0] === goalId) {
        rowIndex = i + 3;
        break;
      }
    }

    if (rowIndex === -1) {
      return { success: false, error: 'Goal not found' };
    }

    // Set Is Active to FALSE
    sheet.getRange(rowIndex, 15).setValue(false); // Column O: Is Active

    log(`Goal archived: ${goalId}`);

    return {
      success: true,
      message: 'Goal archived successfully!'
    };

  } catch (error) {
    log('Error archiving goal: ' + error.message);
    return {
      success: false,
      error: error.message
    };
  }
}

/**
 * Delete goal and its mappings
 */
function deleteGoal(goalId) {
  try {
    const sheet = getSheet('Goals');
    if (!sheet) {
      return { success: false, error: 'Goals sheet not found' };
    }

    // Find row with this Goal ID
    const data = sheet.getRange(3, 1, sheet.getLastRow() - 2, 1).getValues();
    let rowIndex = -1;

    for (let i = 0; i < data.length; i++) {
      if (data[i][0] === goalId) {
        rowIndex = i + 3;
        break;
      }
    }

    if (rowIndex === -1) {
      return { success: false, error: 'Goal not found' };
    }

    // Redistribute freed allocations to remaining goals BEFORE deleting
    const redistributed = redistributeFreedAllocations(goalId);

    // Delete the row
    sheet.deleteRow(rowIndex);

    // Delete the goal's own mappings (after redistribution)
    deleteGoalPortfolioMappings(goalId);

    log(`Goal deleted: ${goalId}`);

    return {
      success: true,
      message: 'Goal deleted successfully!',
      redistributed: redistributed
    };

  } catch (error) {
    log('Error deleting goal: ' + error.message);
    return {
      success: false,
      error: error.message
    };
  }
}

/**
 * When a goal is deleted, redistribute its freed allocation % proportionally
 * to remaining goals that share the same portfolios.
 *
 * Example: Portfolio has Goal A (25%), Goal B (25%), Goal C (50%).
 * Delete Goal A → freed 25%. Remaining ratio B:C = 25:50 = 1:2.
 * B gets 25*(25/75)=8.33, C gets 25*(50/75)=16.67.
 * New: B=33.33→33%, C=66.67→67%. Total=100%.
 */
function redistributeFreedAllocations(deletedGoalId) {
  const sheet = getSheet('GoalPortfolioMapping');
  if (!sheet || sheet.getLastRow() < 3) return [];

  const numCols = Math.min(sheet.getLastColumn(), 7);
  const allData = sheet.getRange(3, 1, sheet.getLastRow() - 2, numCols).getValues();

  // Find which portfolios the deleted goal is linked to and their allocation
  const deletedMappings = [];
  allData.forEach((row, i) => {
    if (row[1] === deletedGoalId && row[0]) {
      deletedMappings.push({ portfolioId: row[3], pct: (row[5] || 0) * 100 }); // Convert decimal to %
    }
  });

  if (deletedMappings.length === 0) return [];

  const results = [];

  deletedMappings.forEach(dm => {
    // Find remaining goals linked to this same portfolio
    const remaining = [];
    allData.forEach((row, i) => {
      if (row[1] !== deletedGoalId && row[0] && row[3] === dm.portfolioId) {
        remaining.push({ rowIdx: i, goalId: row[1], pct: (row[5] || 0) * 100 });
      }
    });

    if (remaining.length === 0) return; // No other goals share this portfolio

    // Redistribute proportionally, fixing rounding so total is exact
    const remainingTotal = remaining.reduce((s, r) => s + r.pct, 0);
    if (remainingTotal <= 0) return;

    // Calculate new percentages (precise)
    const newPcts = remaining.map(r => ({
      ...r,
      newPctExact: r.pct + dm.pct * (r.pct / remainingTotal)
    }));

    // Round all but last, give remainder to last to ensure total is exact
    let allocated = 0;
    newPcts.forEach((r, i) => {
      let newPct;
      if (i === newPcts.length - 1) {
        // Last one gets the remainder to avoid rounding drift
        newPct = Math.min(Math.round(remainingTotal + dm.pct) - allocated, 100);
      } else {
        newPct = Math.min(Math.round(r.newPctExact), 100);
      }
      allocated += newPct;
      sheet.getRange(r.rowIdx + 3, 6).setValue(newPct / 100); // Store as decimal
      results.push({ goalId: r.goalId, portfolioId: dm.portfolioId, oldPct: Math.round(r.pct), newPct: newPct });
    });
  });

  if (results.length > 0) {
    log('Redistributed allocations: ' + JSON.stringify(results));
  }

  return results;
}

// ============================================================================
// GOAL PORTFOLIO MAPPING OPERATIONS
// ============================================================================

/**
 * Get goal portfolio mappings.
 * If goalId is provided, returns mappings for that goal only.
 * If goalId is omitted, returns ALL mappings (used by loadAllData and mappings-list route).
 */
function getGoalPortfolioMappings(goalId) {
  const sheet = getSheet('GoalPortfolioMapping');
  if (!sheet || sheet.getLastRow() < 3) {
    return [];
  }

  const numCols = Math.min(sheet.getLastColumn(), 7); // 7 cols if Investment Type exists, else 6
  const data = sheet.getRange(3, 1, sheet.getLastRow() - 2, numCols).getValues();
  const mappings = [];

  data.forEach(row => {
    if (!row[0]) return; // Skip empty rows
    if (goalId && row[1] !== goalId) return; // Filter by goalId if provided

    mappings.push({
      mappingId: row[0],
      goalId: row[1],
      goalName: row[2],
      portfolioId: row[3],
      portfolioName: row[4],
      allocationPct: Math.round((Number(row[5]) || 0) * 10000) / 100, // decimal → % with 2 decimals (0.8 → 80, 0.0028 → 0.28)
      investmentType: (numCols >= 7 && row[6]) ? row[6] : 'MF' // Column G, default to MF
    });
  });

  return mappings;
}

/**
 * Infer investment type from ID prefix
 */
function inferInvestmentType(id) {
  if (!id) return 'MF';
  if (id.startsWith('PFL-STK-')) return 'Stock';
  if (id.startsWith('INV-')) return 'Other';
  return 'MF';
}

/**
 * Resolve investment display name by looking up from the correct sheet
 */
var _investmentNameCache = null; // set for one save call so the lists are read once, not once per row
function cachedList_(key, fn) {
  if (!_investmentNameCache) return fn();
  if (!_investmentNameCache[key]) _investmentNameCache[key] = fn();
  return _investmentNameCache[key];
}
function resolveInvestmentName(investmentId, investmentType) {
  try {
    if (investmentType === 'Stock') {
      const portfolios = cachedList_('stock', getAllStockPortfolios);
      const p = portfolios.find(p => p.portfolioId === investmentId);
      return p ? p.portfolioName : investmentId;
    }
    if (investmentType === 'Other') {
      const investments = cachedList_('other', getAllInvestments);
      const inv = investments.find(i => i.investmentId === investmentId);
      return inv ? inv.investmentName : investmentId;
    }
    // MF portfolio
    const portfolios = cachedList_('mf', getAllPortfolios);
    const p = portfolios.find(p => p.portfolioId === investmentId);
    return p ? p.portfolioName : investmentId;
  } catch (e) {
    return investmentId;
  }
}

/**
 * Map portfolios/investments to goal
 */
function mapPortfoliosToGoal(goalId, portfolioMappings) {
  try {
    const sheet = getSheet('GoalPortfolioMapping');
    if (!sheet) {
      return { success: false, error: 'GoalPortfolioMapping sheet not found' };
    }

    // Delete existing mappings for this goal
    deleteGoalPortfolioMappings(goalId);

    // Get goal name
    const goal = getGoalById(goalId);
    const goalName = goal ? goal.goalName : '';

    // Add new mappings
    portfolioMappings.forEach(mapping => {
      const mappingId = generateMappingId(sheet.getLastRow());
      const type = mapping.investmentType || inferInvestmentType(mapping.portfolioId);
      const name = mapping.portfolioName || resolveInvestmentName(mapping.portfolioId, type);

      const rowData = [
        mappingId,
        goalId,
        goalName,
        mapping.portfolioId,
        name,
        (mapping.allocationPct || mapping.allocationPercent) / 100, // Convert to decimal
        type // Column G: Investment Type (MF/Stock/Other)
      ];

      sheet.appendRow(rowData);

      // Format the new row
      const newRow = sheet.getLastRow();
      applyDataRowFormatting(sheet, newRow, newRow, 7);
    });

    // No need to recalculate — Goals column I has a live SUMPRODUCT formula
    // that auto-updates when GoalPortfolioMapping changes
    flushSheets_(); // Force formulas to evaluate so that immediate refresh gets new current value

    log(`Investments mapped to goal: ${goalId}`);

    return {
      success: true,
      message: 'Investments mapped successfully!'
    };

  } catch (error) {
    log('Error mapping investments to goal: ' + error.message);
    return {
      success: false,
      error: error.message
    };
  }
}

/**
 * Delete all portfolio mappings for a goal
 */
function deleteGoalPortfolioMappings(goalId) {
  const sheet = getSheet('GoalPortfolioMapping');
  if (!sheet || sheet.getLastRow() < 3) {
    return;
  }

  const data = sheet.getRange(3, 2, sheet.getLastRow() - 2, 1).getValues(); // Column B: Goal ID
  const rowsToDelete = [];

  for (let i = data.length - 1; i >= 0; i--) {
    if (data[i][0] === goalId) {
      rowsToDelete.push(i + 3); // +3 because data starts at row 3
    }
  }

  // Delete rows in reverse order to avoid index shifting
  rowsToDelete.forEach(rowIndex => {
    sheet.deleteRow(rowIndex);
  });

  log(`Deleted ${rowsToDelete.length} portfolio mappings for goal ${goalId}`);
}

/**
 * Get all portfolios filtered by type (Mutual Funds only) and family members
 */
function getPortfoliosForGoalMapping(selectedFamilyMembers) {
  const sheet = getSheet('AllPortfolios');
  if (!sheet || sheet.getLastRow() < 4) {
    return [];
  }

  const data = sheet.getRange(4, 1, sheet.getLastRow() - 3, 16).getValues();
  const portfolios = [];

  // Get investment accounts to filter by owner
  const investmentAccounts = getAllInvestmentAccounts();

  data.forEach(row => {
    const portfolioId = row[0];
    const portfolioName = row[1];
    const investmentAccountName = row[2];
    const currentValue = row[8]; // Column I
    const status = row[15];

    // Only include Mutual Fund portfolios (PFL-MF-*)
    if (!portfolioId || !portfolioId.startsWith('PFL-MF-') || status !== 'Active') {
      return;
    }

    // Find the owner of this portfolio through investment account
    const account = investmentAccounts.find(a => a.accountName === investmentAccountName);
    if (!account) return;

    const ownerMemberId = account.memberId;
    const ownerMemberName = account.memberName;

    // Check if this portfolio's owner is in selected family members
    if (selectedFamilyMembers.includes(ownerMemberName) || selectedFamilyMembers.includes(ownerMemberId)) {
      portfolios.push({
        portfolioId: portfolioId,
        portfolioName: portfolioName,
        currentValue: currentValue,
        ownerMemberName: ownerMemberName
      });
    }
  });

  return portfolios;
}

// ============================================================================
// CALCULATION FUNCTIONS
// ============================================================================

/**
 * Calculate years to go until target date
 */
function calculateYearsToGo(targetDate) {
  const today = new Date();
  const target = new Date(targetDate);
  const diffTime = Math.abs(target - today);
  const diffYears = diffTime / (1000 * 60 * 60 * 24 * 365.25);
  return Math.max(diffYears, 0.08); // Minimum 1 month to avoid division by zero
}

/**
 * Set live formulas for calculated goal columns (G, H, I, J, K, N)
 * These auto-update when portfolio values change — no triggers needed.
 *
 * Formula chain: Portfolio Sheet → AllPortfolios col I → Goals col I → G,H,J,K,N
 *
 * @param {Sheet} sheet - Goals sheet
 * @param {number} row - Row number to set formulas on
 */
function setGoalFormulas(sheet, row) {
  // I: Current Allocated — SUMPRODUCT across MF, Stock, and Other investments
  // Only includes terms for sheets that actually exist (missing sheet refs cause #REF! that IFERROR can't catch)
  const ss = sheet.getParent();

  // MF term (AllPortfolios) — always exists
  const mfTerm = `SUMPRODUCT((GoalPortfolioMapping!B$3:B$200=A${row})*(GoalPortfolioMapping!G$3:G$200="MF")*GoalPortfolioMapping!F$3:F$200*IFERROR(ARRAYFORMULA(VLOOKUP(GoalPortfolioMapping!D$3:D$200,AllPortfolios!A$4:I$200,9,FALSE)),0))`;

  // Stock term — only if StockPortfolios sheet exists
  const hasStocks = !!ss.getSheetByName('StockPortfolios');
  const stockTerm = hasStocks
    ? `+SUMPRODUCT((GoalPortfolioMapping!B$3:B$200=A${row})*(GoalPortfolioMapping!G$3:G$200="Stock")*GoalPortfolioMapping!F$3:F$200*IFERROR(ARRAYFORMULA(VLOOKUP(GoalPortfolioMapping!D$3:D$200,StockPortfolios!A$3:F$200,6,FALSE)),0))`
    : '';

  // Other term — only if OtherInvestments sheet exists
  const hasOther = !!ss.getSheetByName('OtherInvestments');
  const otherTerm = hasOther
    ? `+SUMPRODUCT((GoalPortfolioMapping!B$3:B$200=A${row})*(GoalPortfolioMapping!G$3:G$200="Other")*GoalPortfolioMapping!F$3:F$200*IFERROR(ARRAYFORMULA(VLOOKUP(GoalPortfolioMapping!D$3:D$200,OtherInvestments!A$3:I$200,9,FALSE)),0))`
    : '';

  const currentAllocatedFormula = `=IFERROR(${mfTerm}${stockTerm}${otherTerm},0)`;

  // J: Gap Amount = Target - Current Allocated
  const gapFormula = `=IF(A${row}="","",MAX(0,E${row}-I${row}))`;

  // K: Progress % = Current Allocated / Target
  const progressFormula = `=IF(OR(A${row}="",E${row}=0),"",MIN(1,I${row}/E${row}))`;

  // G: Monthly SIP Needed — PMT formula using live current allocated
  // Uses monthly compounding: months = time to target, mr = (1+CAGR)^(1/12)-1 (equivalent monthly rate)
  // FV of current = I × (1+mr)^months, gap = Target - FV, SIP = PMT(mr, months, 0, gap)
  const sipFormula =
    `=IF(OR(A${row}="",E${row}=0),0,LET(mo,MAX(1,ROUND((F${row}-TODAY())/365.25*12)),mr,POWER(1+R${row},1/12)-1,fvI,MAX(I${row},U${row})*POWER(1+mr,mo),gap,MAX(0,E${row}-fvI),IF(gap<=0,0,-PMT(mr,mo,0,gap))))`;

  // H: Lumpsum Needed = PV of target minus current allocated
  const lumpsumFormula =
    `=IF(OR(A${row}="",E${row}=0),0,MAX(0,E${row}/POWER(1+R${row},MAX(0.08,(F${row}-TODAY())/365.25))-MAX(I${row},U${row})))`;

  // N: Status — compares actual vs expected progress using time value of money
  // Achieved (>=100%), On Track (>=90% of expected), Behind (>=70%), Critical (<70%)
  const statusFormula =
    `=IF(OR(A${row}="",E${row}=0),"",IF(K${row}>=1,"Achieved",LET(yrs,MAX(0.08,(F${row}-TODAY())/365.25),expected,E${row}/POWER(1+R${row},yrs),ratio,IF(expected<=0,1,I${row}/expected),IF(ratio>=0.9,"On Track",IF(ratio>=0.7,"Behind","Critical")))))`;

  sheet.getRange(row, 9).setFormula(currentAllocatedFormula);   // I
  sheet.getRange(row, 10).setFormula(gapFormula);               // J
  sheet.getRange(row, 11).setFormula(progressFormula);          // K
  sheet.getRange(row, 7).setFormula(sipFormula);                // G
  sheet.getRange(row, 8).setFormula(lumpsumFormula);            // H
  sheet.getRange(row, 14).setFormula(statusFormula);            // N
}

/**
 * Calculate inflation-adjusted target
 */
function calculateInflationAdjustedTarget(targetAmount, inflationRate, yearsToGo) {
  return targetAmount * Math.pow(1 + inflationRate, yearsToGo);
}

/**
 * Calculate monthly SIP needed
 */
function calculateMonthlySIP(futureValue, yearsToGo, expectedCAGR, currentAmount) {
  if (yearsToGo <= 0) return 0;

  const months = yearsToGo * 12;
  const monthlyRate = Math.pow(1 + expectedCAGR, 1 / 12) - 1;

  // Future value of current amount
  const fvCurrent = currentAmount * Math.pow(1 + monthlyRate, months);

  // Gap to be filled by SIP
  const gap = futureValue - fvCurrent;

  if (gap <= 0) return 0;

  // SIP formula: PMT = Gap * (r / ((1 + r)^n - 1))
  const sipNeeded = gap * (monthlyRate / (Math.pow(1 + monthlyRate, months) - 1));

  return Math.max(Math.round(sipNeeded), 0);
}

/**
 * Calculate lumpsum needed today
 */
function calculateLumpsumNeeded(futureValue, yearsToGo, expectedCAGR, currentAmount) {
  if (yearsToGo <= 0) return futureValue - currentAmount;

  // Present value of future value
  const lumpsumNeeded = (futureValue / Math.pow(1 + expectedCAGR, yearsToGo)) - currentAmount;

  return Math.max(Math.round(lumpsumNeeded), 0);
}

/**
 * Determine goal status based on progress and time remaining
 * Uses proper time value of money calculation considering CAGR
 *
 * @param {number} currentAllocated - Current portfolio value (today's value)
 * @param {number} targetAmount - Future inflated target amount
 * @param {number} yearsToGo - Years remaining to achieve goal
 * @param {number} expectedCAGR - Expected annual return rate (e.g., 0.12 for 12%)
 * @returns {string} - Status: 'Achieved', 'On Track', 'Behind', or 'Critical'
 */
function determineGoalStatus(currentAllocated, targetAmount, yearsToGo, expectedCAGR) {
  // If already achieved
  const progressPercent = currentAllocated / targetAmount;
  if (progressPercent >= 1) {
    return 'Achieved';
  }

  // Calculate expected current value using compound growth
  // If we had started investing optimally from the beginning, what should our current value be?
  // We work backwards: what present value would grow to targetAmount in yearsToGo years?
  // PV = FV / (1 + r)^n
  const expectedCurrentValue = targetAmount / Math.pow(1 + expectedCAGR, yearsToGo);

  // Calculate actual progress vs expected progress
  const actualProgress = currentAllocated;
  const expectedProgress = expectedCurrentValue;

  // Status thresholds based on how close we are to expected value
  const ratio = actualProgress / expectedProgress;

  if (ratio >= 0.9) {
    // Within 10% of expected - On Track
    return 'On Track';
  } else if (ratio >= 0.7) {
    // Within 30% of expected - Behind
    return 'Behind';
  } else {
    // More than 30% behind - Critical
    return 'Critical';
  }
}



// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

/**
 * Parse a date string into a local-timezone Date object for Google Sheets.
 * new Date("YYYY-MM-DD") creates UTC midnight which GAS may not write as a
 * proper sheet date. Using new Date(year, month-1, day) creates local midnight.
 */
function parseSheetDate(dateStr) {
  if (!dateStr) return new Date();
  if (dateStr instanceof Date) return dateStr;
  // A full ISO time (as getAllGoals sends it: IST midnight = 18:30Z the day before): read it in the
  // script's time zone, so saving a goal back unchanged keeps the same day
  if (/T\d{2}:\d{2}/.test(String(dateStr))) {
    const d = new Date(dateStr);
    if (!isNaN(d.getTime())) return new Date(d.getFullYear(), d.getMonth(), d.getDate());
  }
  // Take just YYYY-MM-DD from any format (date string, etc.)
  const str = String(dateStr).substring(0, 10);
  const parts = str.split('-');
  if (parts.length === 3) {
    return new Date(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2]));
  }
  return new Date(dateStr);
}

/**
 * Generate Goal ID
 */
function generateGoalId(lastRow) {
  const count = Math.max(lastRow - 2, 0) + 1;
  return 'GOAL-' + String(count).padStart(3, '0');
}

/**
 * Generate Mapping ID
 */
function generateMappingId(lastRow) {
  const count = Math.max(lastRow - 2, 0) + 1;
  return 'GPM-' + String(count).padStart(3, '0');
}

/**
 * Get goal types for dropdown
 */
function getGoalTypes() {
  return [
    'Retirement',
    'Emergency Fund',
    'Child Education',
    'Child Marriage',
    'House Purchase',
    'Car Purchase',
    'Vacation',
    'Medical Emergency',
    'Debt Repayment',
    'Business Start',
    'Custom'
  ];
}

/**
 * Export withdrawal plan to sheet (update existing or create new)
 * Only maintains ONE row per goal - updates on subsequent exports
 */
function exportWithdrawalPlan(planData) {
  try {
    const ss = getSpreadsheet();
    const sheetName = 'Withdrawal Plans';

    // Get or create sheet
    let sheet = ss.getSheetByName(sheetName);
    let isNewSheet = false;

    if (!sheet) {
      sheet = ss.insertSheet(sheetName);
      isNewSheet = true;

      // Setup header row
      const headers = [
        'Goal ID',
        'Goal Name',
        'Strategy',
        'Total Amount',
        'Monthly SWP',
        'SWP Duration',
        'Portfolio Details',
        'Last Updated'
      ];

      sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
      sheet.getRange(1, 1, 1, headers.length)
        .setFontWeight('bold')
        .setBackground('#4CAF50')
        .setFontColor('white');

      sheet.setFrozenRows(1);
    }

    // Find existing row for this goal (search by Goal ID in column A)
    const dataRange = sheet.getDataRange();
    const values = dataRange.getValues();
    let targetRow = -1;

    for (let i = 1; i < values.length; i++) {
      if (values[i][0] === planData.goalId) {
        targetRow = i + 1; // +1 because sheet rows are 1-indexed
        break;
      }
    }

    // If not found, append new row
    if (targetRow === -1) {
      targetRow = sheet.getLastRow() + 1;
    }

    // Prepare portfolio details text
    let portfolioDetailsText = '';
    planData.portfolioMappings.forEach(mapping => {
      const portfolio = planData.portfolioDetails.find(p => p.portfolioId === mapping.portfolioId);
      if (!portfolio) return;

      const alloc = mapping.allocationPct || mapping.allocationPercent;
      const withdrawalAmount = planData.strategy === 'lumpsum'
        ? planData.totalWithdrawal * alloc
        : planData.swpAmount * alloc;

      portfolioDetailsText += `${portfolio.portfolioName} (${(alloc * 100).toFixed(0)}%): ₹${Math.round(withdrawalAmount).toLocaleString('en-IN')}\n`;

      portfolio.funds.forEach(fund => {
        const portfolioTotalValue = portfolio.funds.reduce((sum, f) => sum + f.currentValue, 0);
        const fundPercentage = fund.currentValue / portfolioTotalValue;
        const fundWithdrawal = withdrawalAmount * fundPercentage;

        portfolioDetailsText += `  - ${fund.fundName}: ₹${Math.round(fundWithdrawal).toLocaleString('en-IN')}\n`;
      });
    });

    // Prepare row data
    const rowData = [
      planData.goalId,
      planData.goalName,
      planData.strategy === 'lumpsum' ? 'Lumpsum' : 'SWP',
      planData.totalWithdrawal,
      planData.strategy === 'swp' ? planData.swpAmount : '-',
      planData.strategy === 'swp' ? planData.swpDuration + ' months' : '-',
      portfolioDetailsText,
      new Date()
    ];

    // Write data to row
    sheet.getRange(targetRow, 1, 1, rowData.length).setValues([rowData]);

    // Format numbers
    sheet.getRange(targetRow, 4).setNumberFormat('₹#,##0');
    if (planData.strategy === 'swp') {
      sheet.getRange(targetRow, 5).setNumberFormat('₹#,##0');
    }
    sheet.getRange(targetRow, 8).setNumberFormat('dd-mmm-yyyy hh:mm');

    // Auto-resize columns
    sheet.autoResizeColumns(1, rowData.length);

    // Set column widths for better readability
    sheet.setColumnWidth(7, 400); // Portfolio Details column wider

    return {
      success: true,
      sheetName: sheetName,
      action: targetRow > sheet.getLastRow() - 1 ? 'created' : 'updated'
    };

  } catch (error) {
    Logger.log('Error exporting withdrawal plan: ' + error);
    return {
      success: false,
      error: error.toString()
    };
  }
}

/**
 * Show goal withdrawal plan dialog
 */
function showGoalWithdrawalPlanDialog() {
  const html = HtmlService.createHtmlOutputFromFile('GoalWithdrawalPlan')
    .setWidth(700)
    .setHeight(650);
  SpreadsheetApp.getUi().showModalDialog(html, '💸 Goal Withdrawal Planning');
}

// ============================================================================
// MIGRATIONS — Goal schema + GoalPortfolioMapping
// ============================================================================

function migrateGoalRetirementFields() {
  try {
    const ss = getSpreadsheet();
    const sheet = ss.getSheetByName('Goals');
    if (!sheet) return { migrated: false, reason: 'Sheet not found' };

    if (sheet.getMaxColumns() < 24) {
      sheet.insertColumnsAfter(sheet.getMaxColumns(), 24 - sheet.getMaxColumns());
    }

    const expectedHeaders = [
      [22, 'Initial Cost (₹)'],
      [23, 'Retirement Age'],
      [24, 'Date of Birth']
    ];
    let migrated = false;
    expectedHeaders.forEach(function(entry) {
      const cell = sheet.getRange(2, entry[0]);
      if (cell.getValue() !== entry[1]) {
        cell.setValue(entry[1]);
        migrated = true;
      }
    });

    const lastRow = sheet.getLastRow();
    if (lastRow >= 3) {
      const members = getAllFamilyMembers() || [];
      const byName = {};
      let selfMember = null;
      members.forEach(function(member) {
        byName[String(member.memberName || '').trim().toLowerCase()] = member;
        if (String(member.relationship || '').trim().toLowerCase() === 'self') selfMember = member;
      });

      const rows = sheet.getRange(3, 1, lastRow - 2, 24).getValues();
      const retirementValues = rows.map(function(row) {
        let retirementAge = row[22] || '';
        let dob = row[23] || '';
        if (String(row[1] || '').trim().toLowerCase() !== 'retirement') {
          return [retirementAge, dob];
        }

        const savedMember = String(row[3] || '').trim().toLowerCase();
        const member = byName[savedMember]
          || ((!savedMember || savedMember === 'family' || savedMember === 'self') ? selfMember : null);

        if (!dob && member && member.dynamicFields) {
          const dobKey = Object.keys(member.dynamicFields).find(function(key) {
            return ['dob', 'date of birth', 'dateofbirth', 'birthday', 'birth date', 'date_of_birth']
              .indexOf(String(key).toLowerCase().trim()) !== -1;
          });
          if (dobKey && member.dynamicFields[dobKey]) dob = parseSheetDate(member.dynamicFields[dobKey]);
        }

        if (dob && row[5]) {
          const birth = new Date(dob);
          const target = new Date(row[5]);
          if (!isNaN(birth.getTime()) && !isNaN(target.getTime())) {
            retirementAge = Math.round((target.getTime() - birth.getTime()) / (365.25 * 24 * 60 * 60 * 1000));
          }
        }
        return [retirementAge || '', dob || ''];
      });

      sheet.getRange(3, 23, retirementValues.length, 2).setValues(retirementValues);
    }

    sheet.setColumnWidth(22, 50);
    sheet.setColumnWidth(23, 50);
    sheet.setColumnWidth(24, 50);
    sheet.getRange('V:V').setNumberFormat('#,##0.00');
    sheet.getRange('X:X').setNumberFormat('yyyy-mm-dd');
    sheet.hideColumns(17, 8);

    return { migrated: migrated, message: migrated ? 'Retirement goal fields added' : 'Already migrated' };
  } catch (e) {
    log('Goal retirement-field migration error: ' + e.message);
    return { migrated: false, error: e.message };
  }
}

/**
 * Migrate GoalPortfolioMapping sheet to 7-column format and refresh goal formulas.
 * Safe to call multiple times — checks current state before acting.
 * Called automatically from loadAllData() so existing users get upgraded transparently.
 */
function migrateGoalMappingSheet() {
  try {
    const ss = getSpreadsheet();
    const sheet = ss.getSheetByName('GoalPortfolioMapping');
    if (!sheet) return { migrated: false, reason: 'Sheet not found' };

    const lastCol = sheet.getLastColumn();

    // Check if column G header already exists
    if (lastCol >= 7) {
      const header = sheet.getRange(2, 7).getValue();
      if (header === 'Investment Type') {
        return { migrated: false, reason: 'Already migrated' };
      }
    }

    // Add column G header
    sheet.getRange(2, 7).setValue('Investment Type');

    // Backfill existing data rows with "MF" (all existing mappings are MF)
    const lastRow = sheet.getLastRow();
    if (lastRow >= 3) {
      const numRows = lastRow - 2;
      const values = [];
      for (let i = 0; i < numRows; i++) {
        values.push(['MF']);
      }
      sheet.getRange(3, 7, numRows, 1).setValues(values);
    }

    // Set column width
    sheet.setColumnWidth(7, 120);

    // Refresh goal formulas so column I uses the 3-way SUMPRODUCT
    const goalsSheet = ss.getSheetByName('Goals');
    if (goalsSheet) {
      const goalData = goalsSheet.getRange('A3:A').getValues();
      for (let i = 0; i < goalData.length; i++) {
        if (goalData[i][0]) {
          setGoalFormulas(goalsSheet, i + 3);
        }
      }
    }

    log('GoalPortfolioMapping migrated to 7-column format');
    return { migrated: true, message: 'Migration complete' };
  } catch (e) {
    log('Migration error: ' + e.message);
    return { migrated: false, error: e.message };
  }
}

// ============================================================================
// END OF GOALS.GS
// ============================================================================
