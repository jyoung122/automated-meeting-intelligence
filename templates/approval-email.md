Subject: ✅ Meeting logged — Review & approve: {meeting_title}

Hi {rep_first_name},

I have processed your meeting transcript and extracted the following
for your SFDC Event record. Please review:

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Meeting:  {meeting_title}
Date:     {meeting_date}, {start_time} – {end_time}
Duration: {duration_minutes} minutes
Contact:  {primary_contact_name} ({primary_contact_title})
Account:  {account_name}
Opportunity: {opportunity_name}

━━━ Extracted Fields ━━━━━━━━━━━━━━━

{for each field}
{field_number}. {field_label}: {padded} {field_value} {confidence_warning}
{end for}

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

→ Reply "approved" to log as-is
→ Reply with corrections (e.g., "budget is 150k, timeline is Q2 not Q3")
→ No reply needed — auto-logs in {timeout_hours} hours

— AUTX
