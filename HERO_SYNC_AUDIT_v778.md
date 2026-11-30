# Every path a hero can travel (7.78.0 audit)

The owner asked for the whole game to be searched, not just the one screen where
the bug was seen. This is every place a hero roster is read, written, merged or
uploaded, and what it does now.

## The rule

1. A hero belongs to exactly one owner: a Google account id, or `guest`.
2. The account's cloud roster is the truth when that account signs in.
3. A device hero of another owner is **set aside**, never merged and never
   uploaded. It is kept in `black_sword_guest_hero_archive` and can be claimed
   deliberately from Settings.
4. A cloud row only ever contains heroes owned by that account.

## Device storage

| Where | What it does | Owner check |
| --- | --- | --- |
| `Game.getSaveData()` | snapshot of the hero being played | stamps `owner` |
| `Game.storeRoster()` | writes the local roster | stamps roster `owner` and each hero |
| `Game.persistLocalRoster()` | saves the loaded hero into its slot | through `getSaveData` |
| `Game.getRoster()` | reads the local roster | none needed (read only) |
| `Game.getCloudData()` | the payload handed to `saveGame` | through the roster stamps |

## Signing in

| Where | Old behaviour | 7.78.0 |
| --- | --- | --- |
| `Game.adoptAccount()` | moved the guest roster into the account once, then kept a frozen copy in the guest slot when the device had been linked before | carries the roster only for a first, unlinked account and tags it `guest`; otherwise sets it aside. A roster an older build left behind after linking (`black_sword_roster_was_linked`) is never given to a new account |
| `OnlineSystem.prepareGoogleMerge()` | snapshotted the device heroes into `black_sword_pending_google_merge` for an automatic merge | writes no snapshot, clears both merge flags, sets the heroes aside, returns `false` |
| `OnlineSystem.restoreRosterFromCloud()` | merged the device roster into the cloud roster by timestamp, then wrote the result back | cloud roster is used as it is; a roster of another owner is set aside; only a same-owner roster may be reconciled by timestamp |
| `OnlineSystem.cacheCloudSave()` | same merge, from the background cache path | same rule; a foreign roster is set aside and the cloud heroes are applied |
| `OnlineSystem.mergeNewestRoster()` | preferred the newer copy of any slot | only the same owner's copy of the same slot |
| `OnlineSystem.loginWithPlayerPin()` | restores through `restoreRosterFromCloud()` | unchanged code path, new rule |

## Writing to the cloud

| Where | What it does | Owner check |
| --- | --- | --- |
| `OnlineSystem.saveGame()` | upsert into `game_saves` | sets `owner` to the signed-in id and **drops** every hero whose owner differs; a dropped active hero is replaced by a real one |
| `OnlineSystem.flushCloudSaves()` | waits for the queued write | inherits the check |
| `Game.save()` | local write, then `saveGame(stored)` | inherits the check |
| `Game.renameActiveHero()` | local write, then `getCloudData()` | inherits the check |

## Signing out

| Where | 7.78.0 |
| --- | --- |
| `OnlineSystem.signOut()` | forgets the account, then archives whatever is still in the guest slot before the page reloads |
| `Game.forgetAccount()` | when a device that was signed in still holds a guest roster, it is archived first; a plain guest's own heroes are never touched |
| `Game.leaveAccountSession()` | unloads the account hero (unchanged) |

## The one deliberate crossing

`Game.claimArchivedHero()` (button: **Claim the hero waiting on this device**,
Settings; also `OnlineSystem.claimDeviceHero()`) moves one archived hero into the
signed-in account under a fresh slot id, stamped with that account. It never
overwrites an existing hero and never takes the active slot from one.

## What the tests hold down

`tests/account-ownership-v778.test.mjs`

- a hero made before the first sign-in is set aside, not merged;
- the account hero is restored exactly: level, diamonds, items, XP, HP, MP, place;
- signing out leaves a clean guest — no old name, level, hero or diamonds;
- a guest hero can never be written into the account's cloud row;
- a second device's guest hero never joins the account;
- after signing out there is nothing to resume;
- claiming adds a hero without touching what is there.

`tests/item-sounds-v778.test.mjs`

- the eight bag cues are studio rows of their own, with words and real files;
- pickups split soft / metal / paper / coin / quest by the item;
- drops split soft / clink / heavy by the item;
- `drop` is a real command and the item stays on the ground.
