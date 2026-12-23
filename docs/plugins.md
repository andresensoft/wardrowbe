# Plugins

A plugin is a separate service that you run next to Wardrowbe, in any language. Wardrowbe calls it over HTTP to ask for outfit rules, to have AI work done and to report events. The plugin and the app can be changed and updated independently of each other.

Without `PLUGINS_FILE`, Wardrowbe calls nothing and behaves as if plugins did not exist. Plugins cannot be installed from inside the app; only whoever runs the server can add one. Everyone sees the plugins that apply to them under Settings > Plugins, and can switch them off there.

## Try the example

[`examples/plugins/layer-rules/plugin.py`](../examples/plugins/layer-rules/plugin.py) is a complete plugin with two rules: no shorts, tank tops or sandals in the cold, and a sweater only over a plain top.

1. Copy `examples/plugins/plugins.example.json` to `plugins.json` in the repository root.
2. Create a secret with `echo "whsec_$(openssl rand -base64 32)"`. Put it into `plugins.json` and, as `LAYER_RULES_SECRET`, into `.env`.
3. Make `plugins.json` readable for the user the backend runs as (`PUID`, 1000 by default) and nobody else.
4. Start everything:

   ```bash
   docker compose -f docker-compose.yml -f examples/plugins/docker-compose.plugins.yml up -d
   ```

After a change to `plugins.json`, restart `backend` and `worker`. After a change to a plugin's own code, restart only the plugin.

With `docker-compose.prod.yml`, keep the networks that file already gives `backend` and `worker`, and add `plugins` to them.

## Use Claude for the AI work

[`examples/plugins/claude-ai`](../examples/plugins/claude-ai/plugin.py) answers every AI request of the app with [Claude](https://platform.claude.com/docs): reading photos, suggesting outfits and pairings, and requests other plugins make through the app. Each account chooses the model for each of these tasks under Settings > Plugins.

1. Add the entry from `examples/plugins/claude-ai/plugins.example.json` to your `plugins.json`, with a secret as above. Its texts are shown in the settings as they are, so translate them if you like.
2. Put the secret, as `CLAUDE_AI_SECRET`, into `.env`.
3. Create a key in the [Claude Console](https://platform.claude.com/keys/api-keys), limited to one workspace, and put it into `.env` as `ANTHROPIC_API_KEY`. Usage is billed by Anthropic. Set a spending limit in the Console.
4. Start everything:

   ```bash
   docker compose -f docker-compose.yml -f examples/plugins/docker-compose.claude-ai.yml up -d --build
   ```

Keep the `AI_*` settings of the app: that endpoint steps in whenever Claude gives no answer, and does all the work for accounts that switch the plugin off. The plugin logs the model and the tokens of each request.

To offer other models, change the `options` in `plugins.json`. The value is the model id of the Claude API. The plugin needs a model that supports `effort`, which Haiku 4.5, for example, does not.

## Add quick filters to the wardrobe

[`examples/plugins/quick-filters`](../examples/plugins/quick-filters/plugins.example.json) puts a row of buttons such as "Sweaters" and "Trousers" next to the filter button of the wardrobe. One tap shows only those pieces, a second tap shows everything again. The remaining filters move into a window of their own.

This plugin is nothing but an entry in `plugins.json`: the app does the filtering, so there is no container to run, no `url` and no `secret`. Copy the entry into your file, translate the titles if you like, and restart `backend` and `worker`.

## Configuration

| Field | Meaning |
| --- | --- |
| `name` | Lowercase letters, digits and dashes. Used in the logs |
| `title` | Optional name shown in the settings, up to 60 characters. Without it `name` is shown |
| `description` | Optional sentence shown below the title, up to 200 characters |
| `url` | Where Wardrowbe sends every request. Redirects are not followed. Leave it out together with `secret` when the plugin only has `quick_filters` |
| `secret` | `whsec_` and at least 24 base64-encoded bytes, used to sign requests |
| `quick_filters` | Optional list of up to 10 buttons above the wardrobe, see below |
| `hooks` | Any of `outfit.prepare`, `outfit.check` and `ai.complete` |
| `events` | Any of the events below |
| `users` | Optional list of account ids or email addresses. Without it the plugin applies to everyone |
| `settings` | Optional list of choices each account can make for this plugin, see below |
| `settings_title` | Optional heading above the choices, up to 60 characters |
| `key_scopes` | Optional list of the permissions the plugin's API key needs, see [API keys](#calling-the-api-from-a-plugin). Empty for a plugin that needs no key |
| `off_note` | Optional sentence shown while an account has the plugin switched off, up to 200 characters |
| `failure_note` | Optional sentence shown while the plugin does not answer, up to 200 characters |

Each entry in `settings` becomes a list to choose from in the settings overview:

```json
{
  "key": "photo_model",
  "title": "Reading photos",
  "description": "Type, color, material and description",
  "default": "small",
  "options": [
    { "value": "small", "title": "Small", "hint": "cheapest", "description": "Fast and cheapest" },
    { "value": "large", "title": "Large" }
  ]
}
```

`hint` is shown next to the chosen option, `description` in the open list. Both are optional. The choices of the account are sent with `ai.complete`. An account that has not chosen, or whose choice is no longer offered, gets the default.

Each entry in `quick_filters` becomes a button above the wardrobe, in the order of the file:

```json
{ "key": "basics", "title": "Basics", "types": ["t-shirt", "top"], "name_contains": "basic" }
```

| Field | Meaning |
| --- | --- |
| `key` | Lowercase letters, digits and underscores, starting with a letter. Used in the address of the page |
| `title` | What the button says, up to 30 characters |
| `types` | Item types to show, as listed in `backend/app/data/garment_vocabulary.json` |
| `name_contains` | Only items with this text in their name. Upper and lower case do not matter |
| `name_excludes` | Only items without this text in their name |

Give at least one of the last three. An item has to meet all that are given. A button without any matching item is hidden and appears by itself with the first one.

An unreadable or invalid file stops the backend and the worker at startup, with the reason in the log.

## Requests

Every request is a `POST` with this body:

```json
{ "version": 1, "type": "outfit.prepare", "data": {} }
```

`version` only goes up when a change would break existing plugins. New fields can appear at any time, so ignore the ones you don't know.

Requests are signed as described by [Standard Webhooks](https://www.standardwebhooks.com/), in the headers `webhook-id`, `webhook-timestamp` and `webhook-signature`. Check the signature and refuse timestamps older than five minutes. Libraries exist for most languages, and the example does it in a few lines.

Answer with a 2xx status and JSON of at most 256 KB, within 3 seconds. Only `ai.complete` may take longer.

### `ping`

Sent with empty `data` when someone opens or refreshes the overview in the settings, to see whether the plugin is up. Answer it, and any other type you don't know, with a 2xx status. Any other status is shown as an error.

## Settings overview

The overview lists each plugin with its state, what it may do and what it gets to see. This is worked out from `hooks`, `events` and the permissions of the API keys assigned to the plugin, so assign the keys (see below).

The switch applies to one account only. While a plugin is switched off for an account:

- it is not asked for rules or AI answers, gets no events and no `ping` on behalf of that account
- API keys of that account that are assigned to it are refused with 401

The plugin itself keeps running and still works for the other accounts. A key that is not assigned to the plugin is not affected.

## Outfit rules

`outfit.prepare` and `outfit.check` receive `user_id`, `occasion`, `time_of_day`, `date`, `season`, `weather`, `required_item_ids` (pieces the person picked themselves) and `items`. An item has `id`, `type`, `subtype`, `name`, `description`, `primary_color`, `colors`, `pattern`, `material`, `style`, `formality`, `season`, `fit` and `last_worn_at`.

Names, email addresses, locations, body measurements and photos are never sent with these two hooks. Item names and descriptions are, because rules often need them.

### `outfit.prepare`

Called before the AI chooses. All fields of the answer are optional:

```json
{ "exclude_item_ids": ["…"], "note": "It is cold: choose long sleeves." }
```

`note` goes to the AI and may have up to 500 characters. An AI can overlook a note, so use `outfit.check` for a rule that must hold.

A plugin's exclusions are ignored when they would leave too little for a complete outfit. Several plugins are asked at the same time.

### `outfit.check`

Called after the AI chose, and again when a stored suggestion is used. The request also has `outfits`, a list of `{ "index": 0, "item_ids": ["…"] }`. Answer only for the outfits you want to change:

```json
{
  "outfits": [
    { "index": 0, "add_item_ids": ["…"] },
    { "index": 1, "remove_item_ids": ["…"] },
    { "index": 2, "reject": true }
  ]
}
```

Several plugins are asked one after the other, in the order of the file, and each sees what the previous one changed.

Wardrowbe has the last word:

- Only pieces from `items` can be added.
- An added piece replaces one that takes the same place, such as another pair of trousers.
- Pieces in `required_item_ids` are never removed.
- An outfit that is incomplete after a change is dropped.
- When no outfit is left, the person sees a message that no suggestion met the rules.

### When a plugin fails

If a plugin is down, too slow or sends an invalid answer, Wardrowbe logs a warning and goes on without it. The person still gets a suggestion, but that plugin's rules do not apply to it.

The rules cover suggestions made by the built-in AI. Pairings, outfits built by hand and suggestions written by an external agent are not checked.

## AI answers

### `ai.complete`

Called for each request the app would otherwise send to its own AI endpoint:

```json
{
  "user_id": "…",
  "task": "photo",
  "settings": { "photo_model": "small" },
  "messages": [{ "role": "user", "content": [{ "type": "text", "text": "…" }] }],
  "max_tokens": 2000,
  "json": false
}
```

- `task` is `photo` (read a photo), `outfits` (put outfits or pairings together) or `assistant` (a request of another plugin). More can be added.
- `messages` has the format of an OpenAI chat request. Images are `data:` URLs.
- `json` says that the answer has to be JSON.

Answer with `{ "content": "…", "model": "…" }` within `AI_TIMEOUT`. `model` is optional and only logged.

Several plugins are asked in the order of the file until one answers. When none does, the app goes on to the AI endpoint from its own configuration, so stop trying in time and answer with an error status when you cannot help. An empty answer counts as none.

`AI_INTERNAL_ENABLED=false` and the switches below it also stop these requests.

This hook sees more than the others: photos, and everything the app puts into its AI prompts, such as body measurements and style preferences. The names, email addresses and location of the account are not part of it. A plugin that passes requests on to an AI provider sends all of this to that provider.

## Events

| Event | Sent when | Data |
| --- | --- | --- |
| `item.created` | An item was uploaded or split from a photo | `item_id` |
| `item.analyzed` | The AI finished tagging an item | `item_id` |
| `outfit.created` | A suggestion was saved | `outfit_id` |
| `outfit.accepted` | A suggestion was accepted | `outfit_id` |

Every event also has `user_id` and `occurred_at`. Fetch anything else through the API.

Events are sent by the worker, in the same queue as AI tagging, so they can arrive late during a large upload. A failed delivery is tried again after 1 minute and after another 15 minutes, then dropped. An event can arrive twice; `webhook-id` stays the same, so use it to skip repeats. The order is not guaranteed.

## Calling the API from a plugin

List the permissions the plugin needs in `plugins.json`. `without` is optional and tells people what stops working when they leave a permission out:

```json
"key_scopes": [
  { "scope": "items:read", "without": "The plugin cannot find new items." },
  { "scope": "images:process" }
]
```

Each account then creates its key with the button next to the plugin under Settings > Plugins. The listed permissions are preset, and the person can change them, now or later. The key belongs to the plugin, so it pauses together with it.

Keys can also be created under Settings > API keys, for example for a program that is not a plugin. Choose the plugin under "Belongs to plugin" there to assign a key to it.

### `key.created`

Sent once when someone creates a key with the button:

```json
{ "user_id": "…", "key": "wrb_…" }
```

To take the key, store it for this `user_id`, replace an older one, and answer `{ "stored": true }`. Keep it in a file or volume that only the plugin can read, and never log it. Any other answer means that the plugin did not take the key, and the app shows it to the person once, to be entered by hand.

Wardrowbe does not ask the plugin for confirmation later. After a 401, wait for the next `key.created` instead of trying again and again: the key may be revoked, expired, paused or missing a permission.

Send the key as `Authorization: Bearer wrb_…` to `http://backend:8000`.

| Permission | Allows |
| --- | --- |
| `items:read` | `GET /api/v1/items` and everything below it, without image links |
| `items:write` | `PATCH /api/v1/items/{id}` |
| `images:read` | `GET /api/v1/images/…`, and image links in other answers |
| `images:process` | `POST /api/v1/items/{id}/remove-background` |
| `outfits:read` | `GET /api/v1/outfits/{id}`, without the ratings of family members |
| `ai:use` | `POST /api/v1/ai/chat/completions` |

A key belongs to one account and is refused on every other route. It can be revoked at any time.

A plugin that changes an item on `item.created` or `item.analyzed` should check first whether the change is still needed, because events can repeat.

### Using the app's AI

With `ai:use`, a plugin can have the app's AI answer instead of bringing its own key. The route takes OpenAI chat requests, so an OpenAI client works with the base URL `http://backend:8000/api/v1/ai` and the `wrb_…` key. An AI plugin such as the one for Claude answers these requests as the task `assistant`, and the app's own endpoint steps in here too.

Only `messages` and `response_format` (`text` or `json_object`) are used; the model is the choice of the account. Up to 5 images are possible, as `data:` URLs. Streaming is not supported. The limit is 60 requests per minute and account.

## Security

Treat a plugin you did not write like any other program you install on your server.

- **Network:** Give plugins their own network, as the example does. Never attach a plugin to the network of the database and Redis. In the default compose file neither is protected against a container next to it.
- **Published ports:** The default compose file also publishes the database and Redis ports on the host, and the database has a default password. Set `POSTGRES_PASSWORD`, and remove both `ports` entries if you don't need them.
- **Internet:** `internal: true` cuts the plugin off from the internet, so it cannot pass wardrobe data on. Give a plugin that needs a service outside a second network for that, as the example for Claude does.
- **AI:** A plugin with `ai.complete` reads every AI prompt and writes every answer. Use one only if you trust it, and the AI provider behind it, with the photos.
- **Storage:** Don't mount the `wardrobe_data` volume into a plugin.
- **Sign-in:** In development mode (`DEBUG=true` without a sign-in provider) anyone who can reach the backend can sign in as anyone, without a key. The permissions above protect nothing there. Set up sign-in before you run a plugin you did not write.
- **Notes:** A plugin's note becomes part of the AI prompt. It can steer which outfit is chosen, but Wardrowbe still only accepts pieces from the person's own wardrobe.
