// Other Investments the family still has. Sold, Matured and Inactive ones stay in the sheet as history: no total, goal,
// bucket or plan counts them. (The server reads a blank status as Active.)
export const isHeld = (i) => !!i && (!i.status || i.status === 'Active')
/** sold or matured: shown apart on the Other Investments page, not counted */
export const isPast = (i) => !!i && (i.status === 'Sold' || i.status === 'Matured')
