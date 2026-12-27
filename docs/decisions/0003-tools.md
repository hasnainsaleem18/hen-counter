# 3. React, Laravel, PostgreSQL and Python in one repository

**Date:** 2026-12-26

**Problem:** Records must be kept safe and be the same on every phone, and the counting must work without internet.

**Choice:** The app in `web` uses React and TypeScript. The server in `api` uses Laravel and PostgreSQL. Model work in `ml` uses Python. All of it lives in one repository, so one pull request can show a whole change.

**What it costs us:** Three languages to know, and checks that must run only for the part that changed.
