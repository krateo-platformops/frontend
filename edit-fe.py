p='Menu.schema.json'
s=open(p).read()
i=s.index('            "home": {\n              "type": "string"')
j=s.index('            "allowedResources": {\n              "description"')
s=s[:i]+s[j:]
rule="the page `/` opens, when it is allowed to the viewer (a page's krateo.io/nav-home). THE LANDING RULE, over this one resolved Menu: take the items that register a route (a `path`, and not `linkOnly`) in `order` (a stable sort, as the routes are registered), and call one ALLOWED when it has no resourceRefId, or its resourceRefId names a ref that is present in the resolved resourcesRefs (a ref snowplow answered `allowed: false` is dropped before the Menu sees it), or snowplow reported the ref failed (`failedRefs`: not checked, so not denied); and when no ref was checked or denied at all, every item is allowed. `/` opens the first allowed item with `home: true`; if there is none, the first allowed route item; if no route item is allowed, the first route item. Label-less (route-only) items count like any other route item. Several items with `home: true` are not an error: the first in order wins"
old='                  "linkOnly": {'
assert s.count(old)==1
s=s.replace(old,'                  "home": {\n                    "type": "boolean",\n                    "description": "%s"\n                  },\n'%rule+old)
open(p,'w').write(s)
import json; json.load(open(p))
p='navModel.ts'
s=open(p).read()
s=s.replace("    if (!quiet) console.error(\n","    if (!quiet) {\n      console.error(\n")
open(p,'w').write(s)
