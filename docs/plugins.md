# Plugins

A plugin is a separate service that you run next to Wardrowbe, in any language. Wardrowbe calls it over HTTP to ask for outfit rules and to report events. The plugin and the app can be changed and updated independently of each other.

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

## Configuration

| Field | Meaning |
| --- | --- |
| `name` | Lowercase letters, digits and dashes. Used in the logs |
| `title` | Optional name shown in the settings, up to 60 characters. Without it `name` is shown |
| `description` | Optional sentence shown below the title, up to 200 characters |
| `url` | Where Wardrowbe sends every request. Redirects are not followed |
| `secret` | `whsec_` and at least 24 base64-encoded bytes, used to sign requests |
| `hooks` | `outfit.prepare`, `outfit.check`, or both |
| `events` | Any of the events below |
| `users` | Optional list of account ids or email addresses. Without it the plugin applies to everyone |

An unreadable or invalid file stops the backend and the worker at startup, with the reason in the log.

## Requests

Every request is a `POST` with this body:

```json
{ "version": 1, "type": "outfit.prepare", "data": {} }
```

`version` only goes up when a change would break existing plugins. New fields can appear at any time, so ignore the ones you don't know.

Requests are signed as described by [Standard Webhooks](https://www.standardwebhooks.com/), in the headers `webhook-id`, `webhook-timestamp` and `webhook-signature`. Check the signature and refuse timestamps older than five minutes. Libraries exist for most languages, and the example does it in a few lines.

Answer with a 2xx status and JSON of at most 256 KB, within 3 seconds.

### `ping`

Sent with empty `data` when someone opens or refreshes the overview in the settings, to see whether the plugin is up. Answer it, and any other type you don't know, with a 2xx status. Any other status is shown as an error.

## Settings overview

The overview lists each plugin with its state, what it may do and what it gets to see. This is worked out from `hooks`, `events` and the permissions of the API keys assigned to the plugin, so assign the keys (see below).

The switch applies to one account only. While a plugin is switched off for an account:

- it is not asked for rules, gets no events and no `ping` on behalf of that account
- API keys of that account that are assigned to it are refused with 401

The plugin itself keeps running and still works for the other accounts. A key that is not assigned to the plugin is not affected.

## Outfit rules

Both hooks receive `user_id`, `occasion`, `time_of_day`, `date`, `season`, `weather`, `required_item_ids` (pieces the person picked themselves) and `items`. An item has `id`, `type`, `subtype`, `name`, `description`, `primary_color`, `colors`, `pattern`, `material`, `style`, `formality`, `season`, `fit` and `last_worn_at`.

Names, email addresses, locations, body measurements and photos are never sent. Item names and descriptions are, because rules often need them.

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

Create a key under Settings > API keys and give it only the permissions the plugin needs. Choose the plugin under "Belongs to plugin", so that the overview shows these permissions and the key pauses together with the plugin; existing keys can be assigned later. Send the key as `Authorization: Bearer wrb_…` to `http://backend:8000`.

| Permission | Allows |
| --- | --- |
| `items:read` | `GET /api/v1/items` and everything below it, without image links |
| `items:write` | `PATCH /api/v1/items/{id}` |
| `images:read` | `GET /api/v1/images/…`, and image links in other answers |
| `images:process` | `POST /api/v1/items/{id}/remove-background` |
| `outfits:read` | `GET /api/v1/outfits/{id}`, without the ratings of family members |

A key belongs to one account and is refused on every other route. It can be revoked at any time.

A plugin that changes an item on `item.created` or `item.analyzed` should check first whether the change is still needed, because events can repeat.

## Security

Treat a plugin you did not write like any other program you install on your server.

- **Network:** Give plugins their own network, as the example does. Never attach a plugin to the network of the database and Redis. In the default compose file neither is protected against a container next to it.
- **Published ports:** The default compose file also publishes the database and Redis ports on the host, and the database has a default password. Set `POSTGRES_PASSWORD`, and remove both `ports` entries if you don't need them.
- **Internet:** `internal: true` cuts the plugin off from the internet, so it cannot pass wardrobe data on. Remove it only for a plugin that needs a service outside.
- **Storage:** Don't mount the `wardrobe_data` volume into a plugin.
- **Sign-in:** In development mode (`DEBUG=true` without a sign-in provider) anyone who can reach the backend can sign in as anyone, without a key. The permissions above protect nothing there. Set up sign-in before you run a plugin you did not write.
- **Notes:** A plugin's note becomes part of the AI prompt. It can steer which outfit is chosen, but Wardrowbe still only accepts pieces from the person's own wardrobe.
