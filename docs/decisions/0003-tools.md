# 3. React, Laravel, PostgreSQL and Python in one repository

**Date:** 2026-12-26

**Problem:** The first site was one page without a server, so records could not be shared or kept safe.

**Choice:** The app in `web` uses React and TypeScript. The server in `api` uses Laravel and PostgreSQL. Model work in `ml` uses Python. All of it lives in one repository, so one pull request can show a whole change.

**What it costs us:** Three languages to know, and checks that must run only for the part that changed.
