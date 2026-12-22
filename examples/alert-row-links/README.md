---
type: Example
title: frontend example — an Alert with a linked list
description: An Alert whose open list (rowItems) has links, by `rowItems[].href`, for what a message is about.
resource: widgets.templates.krateo.io
tags: [example, widgets, alert]
timestamp: 2026-12-22T00:00:00Z
---

# Alert with a linked list

`rowItems` draws lines under the alert's text straight away (no disclosure). A line with `href` is a link: a path of this portal goes
there in the same tab, anything else opens in a new tab (the same rule as `detailsItems[].href`). A line without `href` stays text.

Use it when the list IS the message (what still uses a thing), and `detailsItems` when it is the long tail behind a sentence.
