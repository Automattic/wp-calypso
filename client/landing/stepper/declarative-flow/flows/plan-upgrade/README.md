# Plan Upgrade Flow

This stepper flow allows users to choose and upgrade to a new plan for their existing WordPress.com site.

## Overview

The plan upgrade flow is designed to provide a streamlined experience for existing site owners to upgrade their plan and proceed directly to checkout. It replaces the legacy `/plans` flow with a modern stepper-based approach.

### Query Parameters

- `siteSlug` - **Required** - The site slug for which to upgrade the plan
- `redirect_to` - URL to redirect to after checkout completion
- `feature` - Filter out all plans which don't provide this feature.
- `hide_free_plan`, `hide_enterprise_plan` - `1` hides that plan, e.g. for a preview site, which only a paid plan keeps.
- `products` - Comma-separated product slugs to check out alongside the selected plan, e.g. a paid plugin or theme. They go to checkout as given, on the term the caller chose: a marketplace subscription bills independently of the plan, so the grid's interval toggle governs the plan only.

### Flow Steps

1. **Plan Selection**
   - Displays available plan upgrades for the existing site using `plans-upgrade` intent
   - Shows current plan + higher-tier plans only (no downgrades)
   - Current plan displays "Your plan" as non-clickable indicator
   - Any upgrade credits are displayed on-screen.
   - For an unbought preview site, the heading names the site and the date it is deleted without a plan. The flow looks this up in the user's preview sites, so it shows from any link, not only the preview's badge.
   - Proceeds directly to checkout after plan selection

## Testing Instructions

1.  Go to /setup/plan-upgrade?siteSlug=foo.wordpress.com where foo is a site you admin
2.  You should see the plans grid, if the site already has a plan, then it should only show that plan and plans you can upgrade to.
3.  You should be able to select and checkout a plan.

## Owned by

Hosting Platform team (@dsas)

## Context

<https://wp.me/p58i-nge>
