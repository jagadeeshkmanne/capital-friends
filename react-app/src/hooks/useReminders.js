import { useMemo } from 'react'
import { useData } from '../context/DataContext'
import { useFamily } from '../context/FamilyContext'
import { allReminders, missingDates } from '../utils/autoReminders'
import { coversPerson } from '../utils/insurance'

/** Every date to remind of, the late first (utils/autoReminders.js), for the family or the member picked on top, and the dates
 *  that are still missing. The Reminders page, Home and the bell all read these; the daily email works out the same ones. */
export default function useReminders() {
  const { liabilityList, insurancePolicies, otherInvList, reminderList, settings } = useData(), { selectedMember } = useFamily()
  return useMemo(() => {
    const d = { liabilityList, insurancePolicies, otherInvList, reminderList, settings }
    const mine = (r) => selectedMember === 'all' || (['premium', 'end'].includes(r.kind) && r.ref ? coversPerson(r.ref, selectedMember) : r.who === selectedMember)
    const everyone = allReminders(d)   // whoever is picked on top: a notification is about the whole family
    return { ready: !!(liabilityList && insurancePolicies && otherInvList && reminderList), items: everyone.filter(mine), everyone, missing: missingDates(d).filter(mine) }
  }, [liabilityList, insurancePolicies, otherInvList, reminderList, settings, selectedMember])
}
