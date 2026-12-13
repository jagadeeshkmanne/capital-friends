// The date picker library and its styles, in a file of their own: loaded the first time a date field is shown
// (see FormDateInput in Modal.jsx), so they are not part of the app's first download
import DatePicker from 'react-datepicker'
import 'react-datepicker/dist/react-datepicker.css'

export default DatePicker
