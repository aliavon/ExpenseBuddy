# Backup retention

Old backups are thinned by age. From every period only the **last** backup of that period stays.

| Backup age | Kept |
|---|---|
| younger than 1 month | every backup |
| 1 to 3 months | the last backup of each hour |
| 3 to 6 months | the last backup of each day |
| 6 to 12 months | the last backup of each week |
| older than 1 year | the last backup of each month |

- Age is measured from the Drive `createdTime` against the current time. Months are calendar months (Mar 31 minus one month is Feb 28).
- Hours, days, weeks and months are UTC. Weeks start on Monday.
- A backup exactly on a boundary belongs to the older, coarser tier.
- A backup is thinned when a newer backup exists in its own bucket, whatever tier that newer backup is in, so the last backup of every period always survives.
- The newest backup is never deleted, and a backup whose `createdTime` cannot be read is never deleted.
- Running the policy again on its own result deletes nothing.

At one backup every five minutes the folder settles at roughly ten thousand files, almost all of them from the last month.

`selectBackupsToDelete(backups, now)` in `src/retention.js` is a pure function that returns the backups to delete; wiring it to Drive (moving files to the Drive trash) is in the service, see the README.
