# Platform Matrix — Weightlifting PR & % Tracker

A mobile-first, offline-capable Olympic Weightlifting PR tracker PWA built for GitHub Pages with **Google Sheets sync** for two athletes (**Suvinon & Carl**).

## Features

- **25 Olympic Weightlifting & Strength Movements** organized into 6 categories:
  - **Snatch**: Muscle Snatch, Power Snatch, Squat Snatch, Snatch Balance, Drop Snatch
  - **Clean**: Muscle Clean, Power Clean, Squat Clean, Clean & Jerk
  - **Squat**: Front Squat, Back Squat, Overhead Squat
  - **Push**: Strict Press, Push Press, Push Jerk, Behind Neck Jerk, Barbell Thruster
  - **Pull**: Snatch Pull, Clean Pull, Snatch High Pull, Clean High Pull, Deadlift, Weighted Pull-Up
  - **Jerk**: Split Jerk, Power Jerk
- **Two Athlete Profiles + Head-to-Head Compare**: Switch seamlessly between Suvinon, Carl, and a side-by-side VS Compare view.
- **KG / LBS Toggle**: Converts PRs, charts, `% 1RM` tables, Estimated 1RM, and barbell plate weights (`20/15 kg` ↔ `45/35 lbs`).
- **PR Dates & Daily % Session Logging**: Log PRs or working sets on any date with bi-directional `% of 1RM ↔ Weight` calculation, sets × reps, Estimated 1RM, and notes.
- **Chronological Date-Axis Charts**: Plots 1RM PR curves alongside daily `%` working sets on a calendar-spaced timeline.
- **Live IWF Bumper Plate Loader & % 1RM Simulator**: Visual colored bumper plate loader, `50%–105%` slider & table, What-If 1RM simulator, and Epley Estimated 1RM calculator.
- **GitHub-Style Heatmap & Ratio Diagnostics**: 20-week training/PR calendar heatmap plus Olympic weightlifting ratio benchmarks.

## Connecting Google Sheets Sync (60-Second Setup)

1. Open your Google Sheet containing the `Logs` and `Athletes` tabs.
2. Go to **Extensions → Apps Script**.
3. Copy the contents of [`google-apps-script/Code.gs`](./google-apps-script/Code.gs) and paste it into the editor.
4. *(Optional)* Set a `SHARED_PIN` inside `Code.gs` so only you and Carl can read/write.
5. Click **Deploy → New deployment → Web app**:
   - **Execute as**: `Me`
   - **Who has access**: `Anyone`
6. Authorize permissions and copy the **Web App URL** (ends with `/exec`).
7. Open the app, click **Connect Sheet**, paste the URL (+ PIN if set), and click **Save & Sync Now**.
8. Click **Copy Invite Link for Carl** inside Sync Settings and send the link to Carl so his phone connects with one tap.
