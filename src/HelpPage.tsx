import { HELP_CONTENTS } from './contents'
import { SUPPORTED_GAMES } from './core/games'
import { LOGO_COLORS } from './core/graphics'
import { MAX_ROSTER, MIN_ROSTER } from './core/roster'
import { GOALIE_RATING_USES, SKATER_RATING_USES, SNES_GOALIE_RATING_USES, SNES_SKATER_RATING_USES } from './core/ratinguse'
import { ROM_BOT_CREDIT } from './core/rombot'
import { SNES_ROM_BOT_CREDIT } from './core/snesrombot'
import { MAX_SECONDS } from './core/settings'
import { SPEED_UP_CREDIT } from './core/speedup'
import { CSV_TABLES } from './core/tables'

export function HelpPage() {
  return (
    <main className="team help" data-no-tabs>
      <h2>How to use NOSE4Web</h2>
      {/* The contents, in the groups of the list of pages on the left. */}
      <div className="contents">
        {HELP_CONTENTS.map(([group, sections]) => (
          <div key={group}>
            <b>{group}</b>
            <ul>
              {Object.entries(sections).map(([id, title]) => (
                <li key={id}>
                  <a href={`#help-${id}`}>{title}</a>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <h3 id="help-start">Getting started</h3>
      <ol>
        <li>
          Click <b>Open ROM…</b> and choose your ROM file. It is read by this browser tab only. Nothing is uploaded.
        </li>
        <li>
          Pick a page from the list on the left. At its top are Help, Walkthroughs (common jobs step by step, such as
          making a ROM of a real NHL season) and the FAQ (short answers to common questions). The rest is in groups:{' '}
          <b>Game</b> (Teams, Game settings, Music, Hacks and Rink colours), <b>League administration</b> (the League
          page, Trade, Bulk changes, Import a team, Real NHL season, New season and Box scores), <b>Files</b>{' '}
          (spreadsheets, pictures and project files) and <b>Review</b> (Check ROM, Changes, Compare ROMs and the Features
          list, everything the editor can do in one list). Links under each page's title, and on most tabs of a team's
          page, go to its part of Help and to the walkthroughs that use it.
        </li>
        <li>
          Or type what you are looking for in <b>Search</b>, above the list: a page or a part of one, a hack, a team, a
          player, or a question for Help. Click a result to go to it. With the keyboard, the arrow keys go through the
          results and <kbd>Enter</kbd> takes the first.
        </li>
        <li>
          <b>Teams</b> opens a team's page. Choose the team from the list at the top of the page; ◀ and ▶ beside it go to
          the team before and after.
        </li>
        <li>
          Make your changes. Most take effect in the editor straight away. The Hacks page waits for its <b>Apply</b>{' '}
          button, and bigger jobs, such as a trade or a bulk change, have a button of their own.
        </li>
        <li>
          Click <b>Download ROM</b> to save the edited ROM, then try it in an emulator.
        </li>
      </ol>
      <p>
        The file you opened is never altered. Each download is a new file, named after the <b>File name</b> box at the top
        of the page. Keep your original ROM somewhere safe all the same.
      </p>
      <p>
        A note at the top reads <i>Not downloaded yet</i> while there are changes you have not saved, and the browser
        will warn you before closing or refreshing the tab.
      </p>
      <p>
        <b>Undo</b> and <b>Redo</b> at the top step back and forward through your changes, as do <kbd>Ctrl</kbd>+
        <kbd>Z</kbd> and <kbd>Ctrl</kbd>+<kbd>Y</kbd>. Typing in one box counts as a single step. Opening a ROM
        starts the history afresh.
      </p>
      <p>
        Your work is also kept in this browser, on this computer, a moment after each change. If the tab is closed or
        refreshed, the welcome screen offers <b>Continue editing</b> to pick it up again, or <b>Discard it</b> (it asks first). Only
        the most recent ROM is kept, the undo history is not, and none of it leaves your computer.
      </p>
      <p>
        A page with several sections shows one at a time: pick one from the tabs along the top, or use the left and
        right arrow keys once a tab is selected. A team's page opens on <b>Team</b> (names, counts and ratings), with
        the players on <b>Roster</b>. <b>All</b> shows every section on one long page. Each page remembers its tab,
        and all the teams share one, so going from team to team stays on, say, Lines. On the Hacks pages,{' '}
        <b>Apply</b> is under every tab.
      </p>
      <p>
        When a page shows all its sections (under <b>All</b>, or on a page without tabs), click a section's heading
        (or Tab to it and press Enter) to fold it away, and again to open it. Folded sections stay folded on every
        team and next time you come back. On the Hacks pages each option has a one-line summary; <b>More about it</b>{' '}
        opens the full description.
      </p>

      <h3 id="help-narrow">On a phone or tablet</h3>
      <p>
        The editor fits itself to the window. On a phone, a tablet held upright, or any narrow window, a few things
        are arranged differently. Nothing is missing.
      </p>
      <ul>
        <li>
          The list of teams and pages is tucked away. The button at the top left names the page you are on; tap it
          to slide the list in, and tap a team or page to go there.
        </li>
        <li>
          The top bar keeps Undo, Redo, the space left in the ROM (such as <i>120 bytes free</i>) and <b>Download ROM</b> in view. <b>More</b> opens the rest:
          adding roster space, opening another ROM, and downloading a patch.
        </li>
        <li>
          Players are shown as cards in place of a wide table. Each card is one line: the checkbox to select them, the player's
          place and position, their name, and a button showing their overall rating. Tap that button to open the card
          and edit their number and every attribute, or to move or delete them. Several cards can be open at once.
        </li>
        <li>Lines are cards too, with one position to a row.</li>
        <li>
          Other wide tables, such as the trade screen's and the League page's, scroll sideways inside their own
          box, with the name column staying in view.
        </li>
      </ul>
      <p>
        Turning a tablet, or resizing a window, switches between the two arrangements at once and keeps your work.
        The keyboard shortcuts for moving between boxes belong to the table arrangement.
      </p>

      <h3 id="help-space">Space in the ROM</h3>
      <p>
        All the teams' names and players share one fixed amount of room in the ROM. The figure at the top of the
        page, such as <i>Rosters: 120 bytes free</i>, is how much of it is left. 0 is normal for the original game and
        nothing is wrong with the ROM: ratings, numbers, lines, colours and pictures don't need this room. If it reads{' '}
        <i>bytes over the limit</i>, you cannot download until you free some room.
      </p>
      <ul>
        <li>Each letter of a player or team name takes one byte (a name with an odd number of letters takes one extra).</li>
        <li>Each player takes 10 bytes plus their name. A newly added player takes 14.</li>
        <li>Ratings, jersey numbers, lines and colours take no extra room, however you change them.</li>
        <li>The room is shared: shortening a name on one team makes room on any other.</li>
      </ul>
      <p>
        The original NHL 94 ROM has no free space at all, so a name can only grow if another shrinks. For that ROM a
        button appears at the top:
      </p>
      <ul>
        <li>
          <b>Add 934 bytes of roster space</b> frees room by moving some text from the opening screens elsewhere in
          the ROM. The ROM stays the same size.
        </li>
        <li>
          After that, <b>Add 512 bytes of roster space</b> frees more by moving the playoff tables too. This doubles
          the ROM file to 2 MB, which emulators and flash cartridges handle normally.
        </li>
      </ul>
      <p>
        Either can be undone with Undo, or by opening the ROM again. ROMs that already have more room, such as the 30-team
        hack, do not show the button and usually have plenty of room already.
      </p>
      <p>
        The original NHL '95 ROM offers <b>Add 16384 bytes of roster space</b> once. It moves the teams to unused
        space in the ROM, as the WN95HL's ROMs have them.
      </p>
      <p>
        A Genesis ROM never grows past 2 MB in the editor, because in a bigger ROM the game can no longer save its
        records. If a 2 MB ROM is full when something needs more room (more roster space, logos, a hack or a new
        player photo), the editor says so and changes nothing. The one exception is chaos's fighting patch (on the
        Hacks page): it makes the ROM 3 MB and still keeps saving working.
      </p>
      <p>
        On the SNES, teams are stored whole in two separate areas, and a team cannot be split between them, so the
        rosters can fit in total and still not fit as whole teams. There the figure at the top reads{' '}
        <i>At least 120 bytes free for each team</i>, or, when a team does not fit, <i>Boston is 12 bytes too
        large</i>. Shortening a few names or removing a player makes it fit. The original game has room for
        every team at 26 players (the most it allows) with names of about 11 letters on average.
      </p>

      <h3 id="help-reset">Resetting changes</h3>
      <p>
        Reset buttons put one thing back to how it is in the ROM you opened and leave everything else you have
        done alone. A button is greyed out while its part is unchanged, so the buttons also show at a glance what
        you have altered.
      </p>
      <ul>
        <li>
          On a team's page: <strong>Reset names</strong>, <strong>Reset team ratings</strong>,{' '}
          <strong>Reset roster</strong> (the players, their order and attributes, and the counts of forwards and
          goalies), <strong>Reset lines</strong>, <strong>Reset organ songs</strong>,{' '}
          <strong>Reset home colours</strong> and <strong>Reset away colours</strong>.
        </li>
        <li>
          Under each logo and banner: <strong>Reset picture</strong>. Below them,{' '}
          <strong>Reset banner colours</strong>.
        </li>
        <li>
          On the <b>Team</b> tab of a team's page: <strong>Reset whole team</strong>, which does all of the above for that
          team and no other.
        </li>
        <li>On the Rink colours page, one button each for the ice and the arena.</li>
        <li>On the Game settings page, one button for each section.</li>
      </ul>
      <p>
        "The ROM you opened" means the file as you opened it, even if you have downloaded your work since. A reset
        is an edit like any other, so Undo brings your changes back.
      </p>
      <p>
        Some things to know. Resetting a roster does not reset the lines, which name players by their place on the
        roster, so reset both if you changed both. If you moved a player to another team, resetting one of the two
        rosters leaves them on both teams or on neither; reset both rosters to put them back. A picture that several
        teams share is reset for all of them. Resetting a roster can need more room than is free if other teams
        have grown; the bytes free at the top will say so. Giving rosters or pictures more room is not something a reset
        undoes.
      </p>

      <h3 id="help-download">Downloading your work</h3>
      <ul>
        <li>
          <b>Download ROM</b> saves the complete edited ROM as a .bin file (Genesis) or .smc file (SNES), ready for an emulator or flash cartridge.
        </li>
        <li>
          <b>Download patch</b> saves an IPS file holding only your changes. Someone with the same ROM you opened can
          apply it with any IPS patching tool to get your version, which lets you share your work without sharing the
          ROM. The patch only fits that exact starting ROM.
        </li>
      </ul>
      <p>
        Both use the <b>File name</b> box at the top. Where it still has the name of the file you opened, the ROM gets{' '}
        <i>_edited</i> added, so that the two are not mixed up. After a download a note says what the file is called and
        leads to the walkthrough on giving it to your league.
      </p>
      <p>
        Before it downloads, the editor asks if something would be left out. Music loaded on the Music page but not
        put in, or other work set up on a page but not done: OK downloads without it, and Cancel stops so you can
        finish it. Choices on the Hacks page not applied yet: OK applies them and then downloads, and Cancel stops.
      </p>

      <h3 id="help-trouble">If something goes wrong</h3>
      <ul>
        <li>
          <b>"This game is not supported yet"</b>: the editor does not recognise the ROM (the message shows the
          code it found).
        </li>
        <li>
          <b>"The team data is not stored as one continuous run"</b> or <b>"does not have the expected layout"</b>:
          the ROM has been rearranged in a way the editor cannot safely write back.
        </li>
        <li>
          <b>The download buttons are greyed out</b>: the team data is over the limit. Shorten some names, remove a
          player, or add roster space.
        </li>
        <li>
          <b>The edited ROM misbehaves in the game</b>: look at <b>Check ROM</b> first, then the lines of any team
          whose roster you changed. If it still fails, open your original ROM again and repeat the changes
          a few at a time to find the one responsible.
        </li>
        <li>
          <b>A paste does nothing or reports the wrong contents</b>: copy again, and allow clipboard access if the
          browser asks.
        </li>
      </ul>

      <h3 id="help-teams">Teams</h3>
      <p>The <b>Team</b> tab of a team's page has:</p>
      <ul>
        <li>
          <b>Location, Initials, Name, Stadium</b>: the four pieces of text the game shows for a team. Only letters,
          digits and common punctuation can be used, since that is all the game's font contains. The team's logos, and on
          the Genesis its banners, are pictures, so a new name doesn't change them: a note under the names says so, goes
          to them, and on NHL 94 for the Genesis can put the new location on the banners for you.
        </li>
        <li>
          <b>Forwards</b> and <b>Goalies (1 for each)</b>: the game decides who plays where by roster order, not by each
          player's own position. The first players on the roster are the goalies, the next ones the forwards, and
          the rest the defencemen; the line under these boxes says how many of each the team has now, and each row's{' '}
          <b>Pos</b> column shows where that player ends up.
          <ul>
            <li>
              <b>Goalies (1 for each)</b> sets how many goalies: four boxes, one for each goalie. Put 1 in a box for each
              goalie, from the left, and 0 in the rest: 1 1 0 0 is two goalies, 1 1 1 0 three. The original rosters
              have other numbers there, such as 13 6 0 0, but the game only checks whether each box is 0, so 13 6 0
              0 plays exactly like 1 1 0 0.
            </li>
            <li>
              <b>Forwards</b> sets how many of the skaters after the goalies are forwards, counted from the top of the
              Skaters table; the rest are defencemen. Adding or deleting a player keeps it right for you. Change it
              yourself to turn the last forward into a defenceman, or the first defenceman into a forward.
            </li>
          </ul>
        </li>
        <li>
          <b>Offence, Defence, Penalty kill, Power play, Home, Away</b>: the six team ratings, which all three games
          read the same way. For Offence (0 to 7), Power play and Home (0 to 2) a high number is good. For Defence (0 to
          7), Penalty kill (0 to 2) and Away (0 to 2, with 3 for the original game's weakest teams) a <b>low</b>{' '}
          number is good. wboy and smozoma first worked out what they mean:
          <ul>
            <li>
              <b>Offence and Defence</b> (the team's, not its players' awareness ratings) only decide the other
              playoff games, the ones the game plays out on its own and shows on the score ticker. The higher a
              team's Offence and the higher the other team's Defence, the more goals it is likely to score. Only 0 to
              7 count. They do nothing in the game you play.
            </li>
            <li>
              <b>Home and Away</b>: when a player comes on the ice, the home team adds its Home rating to their
              Offensive and Defensive Awareness, Stick Handling, Shot Accuracy and Pass Accuracy, and the away team takes its
              Away rating off the same five.
            </li>
            <li>
              <b>Power play and Penalty kill</b>: a team on the power play adds its Power play rating to Offensive
              Awareness, Stick Handling, Shot Accuracy and Pass Accuracy, and a team killing a penalty takes its Penalty kill
              rating off the first three. Because of a bug in the game, the two are used the other way round from
              how the original data and the forums describe them, so Anaheim, meant to be weakest at both, plays with
              the best of both. Earlier versions of this editor followed the forums. The{' '}
              <b>Power play and penalty kill fix</b> on the Hacks page (all three games) makes the game use them as
              intended; with it on, the team page and the Teams spreadsheet show the two that way round.
            </li>
          </ul>
          These are small changes: adding 2 moves a rating less than half of one step. In the Teams spreadsheet they are the six rating columns; older files name the power play and
          penalty kill columns the old way round, and still load into the same values.
        </li>
        <li>
          <b>Overall shown</b>: the team rating the game shows on the matchup screens and the player cards (on the
          Genesis the cards' "Team Rating"). It is just a stored number, so it does not change when the roster does
          (on the Genesis it is only shown, never used in play). <b>Use roster average</b> sets it to the average
          overall rating of everyone on the roster, goalies included, and <b>Bulk changes</b> does that for every
          team at once. The Genesis shows two digits, so it goes up to 99. It is in the Teams spreadsheet too.
        </li>
      </ul>
      <p>
        In the original game the two New York teams are shown using text built into the game ("New York Islanders",
        "New York Rangers"). If you change either team's location, the editor switches the game over to the name
        you typed.
      </p>

      <h3 id="help-players">Players and goalies</h3>
      <p>
        Goalies and skaters are in separate tables because they use the attribute columns for different things. Hover
        over a column heading to see its full name.
      </p>
      <ul>
        <li>
          <b>Name</b>: the game expects a first and last name separated by a space.
        </li>
        <li>
          <b>No.</b>: the jersey number, 00 to 99. A number another player on the team wears too shows in red; hover it to see who.
        </li>
        <li>
          <b>Ovr</b>: the overall rating the game will show. It is worked out from the attributes as you edit and
          cannot be typed in.
        </li>
        <li>
          <b>LV</b>: the <b>league value</b>, a 0–99 rating from the NHL94 Match Viewer project, based on what each
          rating was actually worth in the leagues' own games. The Genesis and SNES games play differently, so each
          has its own formula and the same player can be worth quite different amounts on the two; the editor shows
          the one for your ROM. Like Ovr it updates as you edit, and <b>Show in order of</b> can sort a roster by it.
          The scale runs from the original game's weakest player to its strongest, so a value means the same in every
          ROM of that system. ROMs with 0–15 ratings use a different scale and do not show it. In short, Genesis
          forwards are worth most for Shot Power and lose value for Weight; on the SNES, Weight counts for a player.
          The Walkthroughs page, under <i>What the league value counts</i>, has what each rating is worth for
          forwards, defencemen and goalies on each system.
        </li>
        <li>
          <b>Wgt</b>: weight in pounds, in steps of 8 from 140 to 260.
        </li>
        <li>
          <b>Ratings</b> such as Agl and Spd: seven levels, 0 to 6, the steps the game keeps. <b>Show attributes as</b>{' '}
          the game's ranges shows the range the game displays for each instead, from 25-29 up to 99.
        </li>
        <li>
          <b>H/F</b> (skaters): shooting hand and fighting together, such as R/57. The original game has no
          fights. In it, on the Genesis, fighting decides whether an opponent the player injures is out for the period or
          the game.
        </li>
        <li>
          <b>GlH</b> (goalies): glove hand, L or R.
        </li>
        <li>
          <b>L@0</b> (goalies): not used by the game. Leave at zero.
        </li>
      </ul>
      <p>
        Choose <b>Show attributes as</b> stored values (0-15) to see and choose the raw numbers kept in the ROM. That
        view also allows values the game does not normally use, such as a rating above 6, for experimenting. Such
        values appear in red with a ! in the normal view.
      </p>
      <p>
        Point at a column heading to see what that rating does in play; <a href="#help-ratinguse">What the ratings
        do in play</a> lists them all.
      </p>
      <p>
        The attribute columns start in the league's order: Wgt, Chk, Spd, Agl, ShP, ShA, StH, Pas, OfA, DfA, End,
        Agr, Rgh for skaters, and Wgt, PkC, Spd, Agl, OfA, DfA, StR, StL, GvR, GvL for goalies, with any others after
        them. To change it, press <b>Columns…</b> above the roster and move a column up or down; <b>Reset to
        default</b> puts the league's order back. The order is the same on every page that shows attributes (the
        team page, Trade and the roster card) and is kept in this browser. Exported spreadsheet files put the players
        table's attribute columns in the skaters' order too, and import them in any order, by their headings. The ROM
        keeps the game's own order.
      </p>
      <p>
        To move a player to another place, drag their place number (<b>⠿</b>) up or down; a line shows where they
        will go. Everyone keeps their place on the team's lines (Sc1, Sc2 and so on). Dragging works in roster order with no name filter, on a
        wide window.
      </p>
      <p>The buttons at the end of each row:</p>
      <ul>
        <li>
          <b>↑ ↓</b> move a player up or down the roster one place. The lines keep pointing at the same people. Moving
          a skater across the forward and defence boundary, or between the two tables, changes what they are; so does
          dragging them there.
        </li>
        <li>
          <b>✕</b> deletes a skater. Their places on the lines go to the best spare forward or defenceman, so look over
          the lines afterwards. A team cannot go below {MIN_ROSTER} players, and goalies cannot be deleted directly.
        </li>
      </ul>
      <p>
        On the <b>Roster</b> tab the tables come first. Select players, and the things you can do with them appear in a
        bar along the bottom of the window: copy and paste, move to another team, release, and make up attributes.
        The tools you need less often, the roster card, Reset roster and Quick edit keys, are under{' '}
        <b>More roster tools</b>, below the tables.
      </p>
      <p>
        <b>Add forward</b>, <b>Add defenceman</b> and <b>Add goalie</b> put a new player on the roster, named with
        their roster number, with every attribute at its lowest: a forward after the last forward, a defenceman at the
        bottom, a goalie after the last goalie. The lines keep the players they had. A team can have at most{' '}
        {MAX_ROSTER} players, 15 forwards, 15 defencemen and 4 goalies.
      </p>
      <p>
        To move players, select them, choose the other team beside <b>Move selected to</b>, and click it. A forward
        joins the end of the other team's forwards, a defenceman the end of its roster and a goalie the end of its
        goalies, and both teams' lines are kept in step: where a goalie who left was on the lines, the team's first
        goalie takes their place. Each team keeps 1 to 4 goalies.
      </p>
      <p>
        <b>Show in order of</b> lists the players by first name, last name, jersey number, overall rating or league value, and <b>Find</b> shows
        only those whose name contains what you type. Both change only what you see. The roster itself stays in the
        order the game uses, and the move buttons are switched off until you return to roster order with nothing in
        Find. Players of that name on other teams are listed too: click one to go to them.
      </p>

      <p>
        <b>Roster card (PNG)…</b>, under More roster tools on the Roster tab, saves the roster as a picture to post for
        the league: every player's number, position, overall and attributes, under the team's name and colours. It
        opens its choices first (the sorting, how the ratings are written, and whether to show the overall), then{' '}
        <b>Make card</b> saves the picture. The columns follow the order chosen with <b>Columns…</b>, and the choices are
        kept in this browser.
      </p>

      <h3 id="help-ratinguse">What the ratings do in play</h3>
      <p>
        The NHL94 Match Viewer project worked out what each rating does in the game. Being hot or cold moves a rating up or down a little, and the team ratings nudge some of
        them. What each one does:
      </p>
      <ul>
        {Object.entries(SKATER_RATING_USES).map(([label, use]) => (
          <li key={label}>
            <b>{label}</b>: {use}.
          </li>
        ))}
      </ul>
      <p>And for goalies:</p>
      <ul>
        {Object.entries(GOALIE_RATING_USES)
          .map(([label, use]) => (
            <li key={label}>
              <b>{label}</b>: {use}.
            </li>
          ))}
      </ul>
      <p>
        So for a league: the goalie ratings StR, StL and GvR change nothing; Endurance does nothing with line changes
        off; and in the original game a higher Aggression or GvL does not help. The Aggression bug fix on the Hacks
        page puts Aggression right.
      </p>
      <p>
        On the SNES the ratings do much the same, with the differences below (the column headings on an SNES team
        page show them too). Also, because of the game's hot and cold bug, about half of every player's ratings are
        at the maximum each game, whatever they are in the ROM, unless the ROM has the hot and cold bug fix from the
        Hacks page.
      </p>
      <ul>
        {Object.entries(SNES_SKATER_RATING_USES).map(([label, use]) => (
          <li key={label}>
            <b>{label}</b>: {use}.
          </li>
        ))}
      </ul>
      <p>And for SNES goalies:</p>
      <ul>
        {Object.entries(SNES_GOALIE_RATING_USES).map(([label, use]) => (
          <li key={label}>
            <b>{label}</b>: {use}.
          </li>
        ))}
      </ul>

      <h3 id="help-arrows">Moving with the keyboard</h3>
      <p>
        In the roster tables and the lines table, the keyboard moves from box to box as it does in a spreadsheet.
      </p>
      <ul>
        <li>
          <b>Up</b> and <b>Down</b> go to the same column of the row above or below. <b>Enter</b> goes down.
        </li>
        <li>
          <b>Left</b> and <b>Right</b> go along the row. In a name or a number they move the cursor first, and go to
          the next box only from the end. <b>Tab</b> always goes to the next box.
        </li>
        <li>
          In a list, the arrows move between boxes and no longer change the choice. To choose, hold <b>Alt</b> and
          press <b>Down</b> to open the list, or click it.
        </li>
        <li>
          In an attribute's list, <b>+</b> and <b>-</b> raise and lower it one step, stopping at the top and bottom
          of its range. Either the main keys or the number pad will do, and the key beside minus counts as plus
          without Shift. This changes the one box you are in; the Quick edit keys change every selected player.
        </li>
        <li>
          Clicking into a number box, such as a jersey number, selects it, so what you type replaces it. You can empty
          the box and type the number afresh; it is outlined in red until it holds a number it can take, and shows the
          number as it is again when you leave it. <b>+</b> and <b>-</b> step it, and so do <b>Up</b> and{' '}
          <b>Down</b> in boxes outside these tables.
        </li>
        <li>
          Where attributes show as stored values, type a number into a list to set it. Two digits typed quickly
          together count as one number, so 1 then 2 gives 12. Shown as ratings 0-6, typing 0 to 6 sets a rating.
        </li>
      </ul>

      <h3 id="help-copy">Copy and paste</h3>
      <p>
        Players, lines and playoff draws each have checkboxes to select them, and <b>Copy selected</b> and <b>Paste over selected</b>{' '}
        buttons.
      </p>
      <ol>
        <li>Select the rows to copy and click Copy selected.</li>
        <li>Go to where they should end up: another team, or another ROM open in a second browser tab.</li>
        <li>Select the rows to replace and click Paste over selected.</li>
      </ol>
      <ul>
        <li>A paste replaces the selected rows. It does not insert new ones. To bring in an extra player, add a player first and paste over the new row.</li>
        <li>If you select more rows than you copied, the copied rows repeat to fill them.</li>
        <li>
          A pasted player brings their photo: their own, or, if they had none, the generic picture the game gives a player without one,
          in place of the photo of the player they replace. On the Genesis a player with a photo of their own who was not
          among the featured players is added to them. On the SNES the photo is reshaded to the team's own photo
          colours, so between teams it may look a little different. Players moved with Move selected to, or traded,
          take their photos with them too.
        </li>
        <li>
          <b>Paste attributes only</b> keeps each row's name and jersey number, and its photo.
        </li>
        <li>Goalies can only be pasted over goalies, and skaters over skaters.</li>
        <li>
          Lines are copied as roster positions, not names, so they suit a team whose roster is in the same order. A
          paste is refused if it refers to a position the team does not have.
        </li>
        <li>The first time you paste, your browser may ask permission to read the clipboard. Copying between tabs needs it.</li>
      </ul>

      <h3 id="help-make">Making up attributes</h3>
      <p>
        To fill a roster or make rookies, select players and use <b>Make up attributes</b>, in the bar that appears. Choose
        a kind of skater (all-round, sniper, playmaker, speedster, power forward, two-way forward, grinder, enforcer,
        offensive or stay-at-home defenceman) or of goalie (all-round, quick, positional, rebound control), and a level
        from Superstar to Weak, then press <b>Make</b>. Each player gets that kind's strengths at that level, a little
        different each time, so two snipers are not the same. The <b>Random</b> button, beside Make, gives attributes at
        random around the level instead, with a random shooting or glove hand. <b>Random</b> in the list of levels gives
        each player a level of their own, anywhere from Weak to Superstar. Use both for wholly random players.
      </p>
      <ul>
        <li>Jersey numbers and photos stay, and so do names unless you ask for new ones (below). Make keeps each player's shooting and glove hand. Undo puts the old attributes back.</li>
        <li>
          Turn on <b>with random names</b> to give each player a made-up first and last name too, of the kinds found on
          hockey rosters, and different from everyone else's on the team. They are short and in plain letters, as the
          game's font has no accents, and a longer name takes more room in the ROM.
        </li>
        <li>
          The levels are set against the original game's players: an all-round Superstar comes out at about 95 overall,
          Average at about 60 and Weak at about 42. Enforcers come out lower, as they are made for fighting and hitting
          rather than scoring.
        </li>
        <li>Snipers shoot rather than pass, and playmakers the other way round, through Roughness, which the game uses for that.</li>
        <li>
          Aggression, how often a player takes penalties, follows the kind of player, not the level: low for snipers,
          higher for grinders and enforcers. It stays in the lower half of its range, where the original game does
          not wrap it round.
        </li>
        <li>To make a new player, press Add forward, Add defenceman or Add goalie, select the new row, and make it.</li>
      </ul>

      <h3 id="help-keys">Quick edit keys</h3>
      <p>
        Turn on <b>Quick edit keys</b> (under More roster tools on the Roster tab), select one or more players, and use the top row of the keyboard to change them all
        at once:
      </p>
      <ul>
        <li>
          The keys <kbd>`</kbd> <kbd>1</kbd> <kbd>2</kbd> … <kbd>9</kbd> <kbd>0</kbd> <kbd>-</kbd> <kbd>=</kbd>{' '}
          <kbd>Backspace</kbd> each raise one attribute by a step, in the game's own order (Wgt, Agl, Spd and so on,
          to Agr), whatever order the columns are shown in. <kbd>\</kbd> also works for the last one.
        </li>
        <li>
          Hold <kbd>Shift</kbd> to lower instead.
        </li>
        <li>
          <kbd>+</kbd> and <kbd>-</kbd> on the number pad change the jersey number.
        </li>
      </ul>
      <p>
        The keys do nothing while you are typing in a box. With the option on, hovering over a column heading shows
        its key.
      </p>

      <h3 id="help-lines">Lines</h3>
      <p>
        Each row is one of the game's line combinations, and each column a position on the ice. Choose a player for
        every position. Whether the first line on the list, NLC, plays depends on the game's line changes setting:
      </p>
      <ul>
        <li>
          <b>Off:</b> NLC plays all game. With <b>Line changes Off plays Sc1</b> (Hacks page), Sc1 does instead.
        </li>
        <li>
          <b>Auto:</b> on Genesis, Sc1 is used and NLC is not.
        </li>
        <li>
          <b>On:</b> Sc1 is used and NLC is not. With <b>The NLC line when no line is chosen</b> (Hacks page), NLC comes
          on at even strength when the line change box before a faceoff runs out with no line picked. On NHL 94 Genesis,{' '}
          <b>NLC in Edit Lines</b> then lets you change it during a game, and <b>NLC in Team Roster</b> shows it there.
        </li>
      </ul>
      <p>
        <b>Line change box time</b> (Hacks page) sets how long the line change box stays open before a faceoff. The
        Hacks page can also rename the lines the game prints (Sc1, PP1 and so on) under <b>Line names</b>, up to 3
        letters each. In all three games, NLC also gives the shootout its starting shooters; <b>Shootout shooters
        from Sc1</b> (Hacks page) switches that to Sc1.
      </p>
      <p>
        Each line's <b>Rating</b> is the average overall of its five skaters; point at it to see the forwards and the
        defence pair separately. The team's <b>Overall</b>, above the lines, is the average of every skater on the
        Sc1, Sc2 and Chk lines (each counted once) and the NLC goalie: the team as it plays with line changes on.
        Both update as you change the lines or the players.
      </p>
      <p>
        <b>Build selected</b>, <b>Build all lines</b> and <b>Fix broken lines</b> fill lines from the players' ratings,
        by what each line is for: the best defence pair and forwards on NLC, the best scorers on Sc1, Sc2 and the
        power plays, checkers on Chk, and defensive players on the penalty kill (resting the power play's forwards
        when the roster is deep enough). The best playmaker of the three forwards plays centre. The extra attacker
        is the best scorer not on the line, and the goalie stays the team's current starter.
      </p>
      <p>
        <b>Wingers</b> and <b>Defence</b>, beside those buttons, choose the sides when the two wingers or the two
        defencemen a line is built with shoot with different hands: each on their shooting side (a left shot on the
        left), each on their off side (a left shot on the right, as many players like their wingers), or either. They
        only swap the two players chosen, never change who is chosen, and the choice is remembered in this browser.
      </p>
      <p>
        A defenceman's hand also decides which way they turn when they turn right around: a left shot turns to their
        right, a right shot to their left. So on their shooting side they turn toward the middle, and on their off side
        toward the boards. Tested in the game by the NHL94 Match Viewer project.
      </p>
      <p>
        <b>Fix broken lines</b> rebuilds only the lines with a mistake: an empty position (other than those a 3 on
        3 or smaller ROM leaves empty), a player past the end of the roster, a goalie out of goal or a skater in
        goal, or a skater on a line twice. The ratings are only a guide to how a player plays, so take the result as
        a starting point and change what you like; Undo takes it back. <b>Bulk changes</b> does the same for every team
        at once, with <b>Build every team's lines</b> and <b>Fix broken lines only</b>.
      </p>
      <p>
        Each position offers only the players it is for, as the game's own Edit Lines does: goalies in the G column,
        defencemen at LD and RD, and forwards at LW, C and RW and as the extra attacker (EA). Whether a skater
        is a forward or a defenceman comes from the roster: the forwards come first. Choosing a player who is already
        in another position on the line swaps the two, so no one is on a line twice.
      </p>
      <p>
        A player twice on a line needs fixing. The game puts both copies on the ice, but soon one of them leaves,
        and the team plays a skater short, with no penalty, until the next line change. With line changes off, that
        can be the rest of the period. Check ROM reports it as a problem, and the editor shows the two positions in
        red. The extra attacker does not count: the original game often repeats a player there. Deleting a player,
        or loading a roster from the spreadsheet files, never leaves one twice on a line: their places go to another
        skater.
      </p>
      <p>
        Some ROMs put a skater out of their role on purpose, such as forwards on the points of a power play, or a
        forward on defence in the original SNES game. The editor keeps such a choice, labels it with their role, and
        Check ROM notes it. If you choose someone else, you cannot pick them there again except through the
        spreadsheet files. A ROM with the hack <b>Any skater at any position in Edit Lines</b> (NHL 94, Genesis and
        SNES) or <b>Any skater at any position</b> (NHL '95), on the Hacks page, lets players do this in the game.
        There every position offers every skater, and Check ROM does not mention it.
      </p>
      <p>
        On both systems the game's Edit Lines shows only four positions for the penalty-kill lines (PK1 and PK2):
        LD, RD, LW and C. Their RW is still used, though: a short-handed team that pulls its goalie sends that skater
        on, not the extra attacker, who only comes on at full strength (found by the NHL94 Match Viewer project). The
        editor shows that RW with a dashed border, and you can change it like any other position. The game's own Edit
        Lines never lets you change the extra attacker either, on any line.
      </p>
      <p>
        ROMs hacked to put fewer skaters on the ice, such as 3 on 3, 2 on 2 and 1 on 1, leave the unused positions
        empty on every team. The editor recognises this: those positions show <b>Empty</b>, Check ROM does not
        report them, and the lines sheet of the spreadsheet files has blank cells for them. Leave them empty unless
        you know the ROM uses them. The League page rates a first line on the skaters it has. These ROMs are played
        with line changes off, so NLC is the only line that matters in them.
      </p>

      <h3 id="help-colours">Team colours</h3>
      <p>
        Each team has 16 home and 16 away colours. Click a swatch to select it; its purpose, such as{' '}
        <i>Pants (dark)</i>, is shown beside the controls. Change it with:
      </p>
      <ul>
        <li>the <b>Red, Green, Blue</b> sliders, each with the levels the console can show;</li>
        <li>
          <b>Pick</b>, your browser's colour chooser;
        </li>
        <li>
          <b>Pick from screen</b> (Chrome and Edge only), which takes the colour of anything you click on your
          screen;
        </li>
        <li>
          <b>Pick from an image…</b>, which shows a picture you choose, such as a logo, and takes the colour where
          you click.
        </li>
      </ul>
      <p>
        Every colour is matched to the nearest one the console can display, so a picked colour may shift
        slightly. The pictures beside the swatches redraw as you work. <b>Copy from away</b> and{' '}
        <b>Copy from home</b> copy one set over the other.
      </p>

      <h3 id="help-pictures">Logos and banners</h3>
      <p>
        On the Genesis, the <b>Logos and banners</b> tab of a team's page has its four pictures: the{' '}
        <b>centre ice logo</b>, the <b>menu logo</b>, the <b>menu banner</b> and the <b>in-game banner</b>. Each can be
        drawn in the editor, or changed in another program. (For the SNES, see <i>The SNES game</i>, below.)
      </p>
      <p>
        <b>Draw…</b> opens the picture drawn large, to paint pixel by pixel in the colours the game gives it:
      </p>
      <ul>
        <li>
          <b>Pencil</b>, <b>Eraser</b> (back to see-through), <b>Fill</b> (the joined pixels of one colour),{' '}
          <b>Pick a colour</b> (from the picture), <b>Line</b>, <b>Rectangle</b>, <b>Filled rectangle</b>,{' '}
          <b>Copy</b> (drag over a part of the picture) and <b>Stamp</b> (click to put the copied part down). The
          letters P, E, F, I, L, R, B, C and S choose them.
        </li>
        <li>
          <b>Mirror left and right</b> paints each stroke on both sides, for a logo that is the same both ways.{' '}
          <b>Flip left to right</b> and <b>Flip upside down</b> turn the whole picture over, and the arrows move it
          a pixel at a time.
        </li>
        <li>
          The colours to paint with are only those the picture can use: the home colours for the centre ice logo,
          the banner colours for a menu banner, and for the menu logo white, black and its nine own colours, which
          can be changed right there. The grid marks every pixel, and its darker lines the squares of 8 by 8 pixels
          the game builds every picture from.
        </li>
        <li>
          Each stroke goes into your work when you let go of the mouse, so <b>Undo</b> takes back one stroke at a
          time. A stroke that makes the picture need more room than the game has is not kept: the editor says{' '}
          <b>Edit rejected</b>, and why, beside the picture.
        </li>
      </ul>
      <p>Or change a picture in another program:</p>
      <ol>
        <li>
          Click <b>Export PNG</b> to save the picture as it is now.
        </li>
        <li>Change it in any image editor. Work zoomed in; these are small pictures.</li>
        <li>
          Click <b>Import…</b> and choose your file.
        </li>
      </ol>
      <ul>
        <li>
          A <b>logo</b> can be any size, such as one from the web: the see-through room around it is cut off, it is shrunk
          to fit, keeping its shape, and its colours are brought down to what the logo can have. Simple logos with few
          colours come out best; touch it up with <b>Draw…</b>. At the picture's own size (48 by 32 for the centre ice logo,
          48 by 48 for the menu logo) every pixel stays as you drew it.
        </li>
        <li>
          A <b>banner</b> has to be 88 by 16, or bigger in the same shape (twice as wide and twice as high, say).
        </li>
        <li>See-through parts of your image stay see-through, showing the ice or the menu behind.</li>
        <li>
          A logo saved with a solid background (MS Paint cannot save a see-through one, and nor can a JPEG) has the background
          around it made see-through when you import it, on both platforms: the colour in its four corners, where it reaches
          the edge. Press <b>Import it with its background instead</b> to keep the background. Banners are left as they are.
        </li>
        <li>
          The <b>centre ice logo</b> is drawn with the team's 16 home colours, the same ones the players wear. Every
          pixel is matched to the nearest of them, so set the home colours first.
        </li>
        <li>
          The <b>menu logo</b> can use white, black, and {LOGO_COLORS} colours of its own, taken from your image.
          If the image has more, the least used are merged into the nearest.
        </li>
        <li>
          The <b>menu banner</b> has two stripes in the team's <b>menu banner colours</b>, which are set just below
          the pictures, plus the fixed colours of the lettering.
        </li>
        <li>The <b>in-game banner</b> uses 16 colours that every team shares.</li>
      </ul>
      <p>
        The game builds each picture from squares of 8 by 8 pixels and keeps only one copy of squares that are the
        same, so empty areas, plain areas and repeated shapes take less room than fine detail. The room is limited
        and shared: in the original game, the menu logos of all teams have space for only about eleven more squares
        between them, and the banners have none to spare beyond what the replaced banner frees. If a picture does
        not fit, the editor says by how much and changes nothing.
      </p>
      <p>
        When that happens, <b>Give logos and banners more room</b>, below the pictures, moves the menu logos and both
        sets of banners to unused space at the end of the ROM, where every one of them can be as detailed as you
        like. In the original game this doubles the ROM file to 2 MB, which emulators and flash cartridges handle
        normally. It cannot be undone except with Undo or by opening the ROM again, and the button disappears once
        the pictures have their room.
      </p>
      <p>
        Some hacked ROMs, such as the 30-team one, show the same two menu banners for every team: one saying
        "Home" and one saying "Visitor". The editor then lists a home and a visitor menu banner, and replacing
        either replaces it for every team. Give the logos and banners more room and each team gets a home and a
        visitor banner of its own, which you can then replace one team at a time, for instance with team names.
      </p>
      <p>
        In the original game the two All-Star teams share one centre ice logo, so changing it for one changes it
        for both. Logos and banners are not part of the spreadsheet files.
      </p>
      <p>
        <b>Banner lettering</b> makes a banner for you. Type what it should read and choose which banner to use it
        for. It is drawn in the game's own lettering, with the frame and the two stripes the game's banners have;
        the stripes take the team's menu banner colours, so set those first for the in-game banner, whose stripes
        are fixed when it is made. Capital letters, digits, and these marks can be drawn:{' '}
        <code>{'. , : ; ! ? \' " - _ / \\ ( ) [ ] < > + = * # $ % & @'}</code>. A name has to fit
        in 82 pixels, about twelve letters, so use a short form for a long one. A banner starts out reading the
        team's location, as the original game's do.
      </p>
      <p>
        In NHL 94 the in-game banners share the 16 arena colours with the crowd, so a stripe colour that is not
        among them shows as the nearest one. Under the <b>menu banner colours</b> the page shows each stripe as the
        game will, and says when it is far off. <b>Use this colour in the game too</b> puts that colour in place of
        arena colour B, a dark green that only the crowd and a few in-game banners use, so it changes there too
        (and on the playoff tree, which has its own copy); then letter the in-game banner again. Tested in the game by
        the NHL94 Match Viewer project. The other arena colours also colour the menus, the score, the
        players' arrows, the referee or the energy bars, so they are left alone. All 16 are on the Rink colours
        page. On the SNES each team's banner has colours of its own, and in NHL '95 the in-game banners are
        pictures that keep their own colours.
      </p>
      <p>
        <b>Another team's banners</b> gives this team a copy of another team's banners, and their stripe colours
        unless you turn them off, for example to give Anaheim Detroit's. The other team keeps its own. On the SNES,
        where a banner is just its colours and the name lettered on it, <b>Use the banner of</b> under the name
        banner colours copies both. The banner names share very little room, so a longer name may not fit until
        others are shortened; the page says so.
      </p>
      <p>
        <b>Copy to another team</b>, on a team's page after its logos and banners, copies the team's colours, its logos and banners, or
        both, over another team's. It is a quick way to start a new team from one that looks similar. On the SNES it
        copies the home and away colours with the name banner colours, and the team logo, centre ice logo and score
        logo; a centre ice logo that other teams share in the ROM changes for them too, as when it is replaced.
      </p>

      <h3 id="help-genesis-score-logos">Score logos (Genesis)</h3>
      <p>
        During play the game shows each team's three letters in the score box. <b>Add score logos for every team</b>,
        under Score logo on any team's page, shows a small logo there instead (an idea from McMarkis's 32-team SNES
        build). The score box grows a little taller to make room for a 24 by 16 pixel logo beside each score. The
        home team plays in its home colours and the visitors in their away colours, so each team has two logos, one
        in each set of colours, both on black (the uniform's third colour, black in the original game). Every team
        starts with logos made from its centre ice logo. Import or draw the home one and the away one is made from
        it; changing the uniform colours changes the logos with them. <b>Show Boston's letters instead</b> and{' '}
        <b>Give Boston a score logo</b> act on that team alone, and <b>Take score logos out of this ROM</b> puts the
        game back as it was. In the original game, adding them makes the ROM 2 MB. ROMs with a different score box,
        such as EVO, do not offer them. For the SNES, see <i>The SNES game</i>, below.
      </p>

      <h3 id="help-genesis-blood">Head bleeding (Genesis)</h3>
      <p>
        In NHLPA '93 a player hurt by a check lies on the ice with blood spreading from their head; NHL 94 took the blood
        out. <b>Head bleeding</b>, under Looks and sound on the Hacks page, brings it back for a player hurt for the
        game: they fall and lie still as before, now with a little blood that spreads. A player out for the period
        writhes as before, without blood. Only the look changes. The blood uses two of the arena's colours (dark reds in the original game). In the
        original game it makes the ROM 2 MB. Like every hack it goes in when you press Apply, and turning it off puts
        the game back as it was. ROMs with different player graphics, such as EVO, do not offer it.
      </p>

      <h3 id="help-photos">Player photos</h3>
      <p>
        On the Genesis, the <b>Player photos</b> tab of a team's page lists the team's featured players. The team setup screen shows the
        cards of the first six in turn, so a team always keeps at least six; the matchup screens show the photo of
        any player in the list, and a generic goalie or skater picture for everyone else. In the original game some
        teams have only generic pictures, and the 30-team ROM lists 26 players a team.
      </p>
      <ul>
        <li>
          <b>Import…</b> takes an image of any size: the square in its middle is shrunk to 48 by 48 and shaded in
          the eight greys the game shows photos in (some hacks give them other colours). <b>Export PNG</b> saves a
          photo, <b>Draw…</b> changes it pixel by pixel.
        </li>
        <li>
          A player who has a generic picture, or one shared with another player, gets a photo of their own when you
          import or draw one, added at the end of the ROM; the others keep theirs.
        </li>
        <li>
          In the editor, photos follow their players: when you move, trade, release or reorder players, each takes
          their photo along (and on the Genesis their place among the featured players; one who leaves is replaced there
          only if the team would have fewer than six). <b>Import a team</b> brings a team's photos with its roster,
          under <b>Player photos</b>. ROMs edited elsewhere may have photos on the wrong players: choose who each is
          for in its list. Check ROM warns about a setup screen card for a player the roster does not have.
        </li>
        <li>
          The arrows change the order, which matters for the setup screen's first six. <b>Add a photo for…</b>{' '}
          adds a player, with the generic picture until you give them one. Undo takes any of it back.
        </li>
      </ul>
      <p>
        On the SNES every player has a photo, shown on the player cards and the matchup screens: one for each place
        on the roster. Those without one of their own share generic goalie and skater pictures, coloured in the
        team's colours. A team's photos all share its 15 photo colours;
        see-through parts show the card behind. Photos follow their players here as on the Genesis; one traded
        to another team is drawn in that team's photo colours. Colours 1 to 12 are the skin and hair shades every
        team has, and 13 to 15 the uniform as the photos show it. These are separate from the home and away colours,
        so when you change a team's colours, change them too under <b>Uniform colours in the photos</b>, and its
        photos follow. <b>Swap with…</b> swaps two players' photos, to fix a ROM whose photos are on the wrong
        players. Importing a team with its photos brings its photo colours too.
      </p>
      <p>
        <b>Making SNES photos look good.</b> Choose <b>Import…</b> under the player, and a preview shows the photo in the
        game's colours before it goes in.
      </p>
      <ul>
        <li>
          Start with a clear, evenly lit photo of the head and shoulders, cropped to a square. Don't shrink it to 48 by 48
          yourself: the editor does that. Black and white photos work too.
        </li>
        <li>
          <b>Skin tones</b> gives the face and hair the game's own browns, by how light or dark each part is, and uses the
          uniform colours only where the photo has them. <b>Mixed dots</b> is the old way: it mixes dots of the nearest
          colours, and looks speckled unless the photo is already in warm skin tones.
        </li>
        <li>
          If the face is too light or too dark, move <b>Brightness</b> and <b>Contrast</b>. Lower the brightness if white
          spots show on the skin.
        </li>
        <li>
          A plain background is made see-through, so that the card shows behind the player; clear the box if it takes
          part of the photo with it. Erase a busy background first, in a program that can save see-through PNGs, such as
          photopea.com or GIMP.
        </li>
        <li>
          Choose <b>Use this photo</b>, then touch it up with <b>Draw…</b>. A photo saved with <b>Export PNG</b> and changed
          in only its own colours goes back in as it is, without a preview.
        </li>
      </ul>
      <p>
        Photos imported with <b>Picture files</b> use Skin tones too, without a preview.
      </p>

      <h3 id="help-settings">Game settings</h3>
      <p>
        The page's tabs are <b>Menu and clock</b>, <b>Playoff draws</b>, <b>Screen text</b> (the matchup text, the
        credits and the rule messages) and <b>Pictures</b> (the announcer, the splash screen, the main menu background, the Stanley Cup screen and the title screen picture).
        Each game shows only the ones it has. The music has a page of its own, <b>Music</b>. Moving the teams into
        another order is on the Bulk changes page.
      </p>
      <ul>
        <li>
          <b>Main menu starting choices</b>: what each item on the game's main menu is set to when the game starts:
          the play mode, the two teams, the period length, penalties, line changes, goalie control, and on the
          Genesis the players and user records. A league can set its usual game up so that nobody has to change the
          menu before playing. The SNES 32-team builds add a Fighting line (On, Off
          or After Whistle).
        </li>
        <li>
          <b>Teams in the menu</b>: for a league smaller than the ROM. The menu offers only the first so many teams
          in the team list, so put the league's teams first; the rest stay in the ROM. The game also sticks to them
          when it picks two teams for the demo and for new playoffs, and, with 18 teams or more, for the other scores
          of the day. With 4 to 17 teams, <b>Other scores from these teams only</b> does that too, with fewer games. It
          turns on by itself when you change the number of teams; in a ROM whose menu already offers fewer teams, tick it
          yourself. If one of the two teams the menu starts on is no longer offered, the last team offered takes its place.
        </li>
        <li>
          <b>Clock</b>: the period lengths in seconds, with the text the menu shows for each, and the overtime and
          shootout lengths. The most a clock can hold is {MAX_SECONDS} seconds. Changing the seconds does not rewrite
          the menu text, so change both. What happens when a game is still tied is on the Hacks page, under Rules; a button
          on each goes to the other. On the SNES, <b>Computer pulls its goalie</b> sets how many goals behind, and how
          late in the third period, the computer does it.
        </li>
        <li>
          <b>Announcer picture</b>: Ron Barr's picture before each game, on the Genesis's matchup screen and the
          SNES's scouting screen. <b>Import a picture</b> puts one of your own in its place.
          <ul>
            <li>
              Genesis: inside the grey frame, 58 by 67 pixels, in a few colours. A head-and-shoulders photo works best.
            </li>
            <li>
              SNES, in 15 colours, either beside the scouting report's box (72 by 128 pixels at the right, filled and
              cropped to fit, so a tall picture works best) or in Ron Barr's whole place (208 by 128, with the box and
              its text drawn over it as over Ron Barr). The whole-place picture has limited room, so it has to be a
              cut-out like Ron Barr: a figure on a see-through background. The desk goes, and the screen's frame shows
              wherever the picture leaves space.
            </li>
          </ul>
          <b>Export as PNG</b> saves the picture, and <b>Put back the original</b> brings back the one the ROM was
          opened with. Tested in the game by the NHL94 Match Viewer project.
        </li>
        <li>
          <b>Ron Barr's matchup screen text</b>: what the announcer says in the box before each game, line by line,
          with when the game shows each line. You can change what each line says, but not how many lines there are.
          Words in braces, such as <code>{'{home goalie}'}</code> or <code>{'{crowd record}'}</code>, are filled in by
          the game; the full list is under the lines, and the preview shows the box with example names. The new text
          has to fit in the room the original takes (on the Genesis, emptying the goalies line, which the game never
          shows, gives more room). Some league ROMs (CDL, the CDL dynasty ROM, DPWM3, IDL5, RGDL) had a line taken
          out by hand, so their later lines show at the wrong times and the game can freeze when one team is much
          hotter than the other; <b>Put the missing line back</b>, in the section, fixes it. The game has no &amp;,
          and the Genesis shows ( and ) as small angle brackets. Not offered on EVO, which has its own matchup screen.
          Tested in the game by the NHL94 Match Viewer project.
        </li>
        <li>
          <b>Title screen credits</b> (NHL 94 Genesis): the credits the title screen rolls, a box for each page, one line of
          text to a line of the box. A league can put its own name in them. The original game's pages have up to 4
          lines of up to 25 letters, and the game centres each line; a $ sign shows as the copyright sign. They must
          fit the room the ROM has for them, and the count above the boxes says how much is used. The first page is
          EA's copyright notice; a fourth line on it shows right at the bottom edge of the screen. There must be at
          least one page after the first. The game rolls the credits once after power-on or reset, then goes to the
          menus. If a ROM made with an older NOSE4Web crashes on the title screen, open it here and download it again:
          that fixes it. From smozoma's forum guide; tested in the game by the NHL94 Match Viewer project.
        </li>
        <li>
          <b>Title screen credits</b> (SNES): a box for each credit title. Its first line is the title, and each line
          after it is a name under that title, shown one at a time; every title needs at least one name. The game has
          capital letters (lower case is shown as capitals), digits, spaces, "." and "@", which shows as the copyright
          sign. They must fit the room the ROM has, and the count above the boxes says how much is used (a line used
          twice only counts once). The two copyright lines cannot be changed. The title screen lasts the same time
          however many credits there are, and the original's 17 titles fill nearly all of it, so with fewer titles
          the screen waits with no credits before going to the menus (about a minute with 5). Tested in the game by
          the NHL94 Match Viewer project.
        </li>
        <li>
          <b>Rule messages</b>: the text shown for icing, penalties and so on, how long each stays on screen, and
          the penalty minutes. A message cannot be longer than the space the game gives it. Some appear more than
          once because the game keeps separate copies for different situations. If you change how long a fight's
          penalty is, give <b>Fighting</b> and <b>Fighting *</b> the same minutes.
        </li>
        <li>
          <b>Playoff draws</b>: the game picks one of these at random when a new playoff starts. Each lists 16 teams
          in seeding order. A warning appears if a team is in one draw twice. <b>Fill the draws with the league's
          teams</b> makes new draws from the teams the menu offers (leaving out All-Star teams), each of them in at
          least one draw. It shows whenever there are enough league teams, at least 16. For{' '}
          <b>Playoffs start in round 2</b> (Hacks page, all three games), <b>Fill the draws for round 2</b> puts 8 of the
          league's teams in each draw, each twice side by side, every team in at least one draw. Finish any playoffs under
          way before changing the draws: they carry on with the new draws' teams. New playoffs
          freeze the game when started with a team that no draw has, so <b>Check ROM</b> says so.
        </li>
        <li>
          <b>Splash screen</b> (NHL 94 Genesis): the second screen at start-up, High Score Productions and Mark Lesser
          Presents in the original game. Import a picture of your own, such as the league's logo, and it takes the
          whole screen, 320 by 224 pixels; a picture of another shape is fitted inside it, on black. The screen can
          show up to 60 colours, and only a few in any small area, so a very colourful picture is simplified to fit.
          wboy's 30-team ROMs already have their own splash screen, which shows here too. <b>Export as PNG</b> saves
          the screen as it is; <b>Put back the original</b> restores the original game's. From kingraph's forum
          reference; tested in the game by the NHL94 Match Viewer project.
        </li>
        <li>
          <b>Main menu background</b> (NHL 94 Genesis): the picture behind the Game Setup screen. Import a picture of your
          own and it is fitted inside the screen, 320 by 224 pixels, in up to 25 colours plus the menu's white, greys
          and black. Room is limited, so a detailed picture is simplified to fit: logos and simple designs come out
          clean, photos blocky. The parts the menu always covers are left blank, so the room goes to the parts that
          show. A picture added with Drezz's forum guide shows here with a warning, because it is too big and draws
          over the team banners; importing it again here makes it fit. Based on Drezz's guide; tested in the game by
          the NHL94 Match Viewer project.
        </li>
        <li>
          <b>Stanley Cup screen</b> (Genesis NHL 94): the playoff tree&apos;s background and its cup, which show in every
          round of the playoffs. The matchup screen and the other screens keep their own background.
          <ul>
            <li>
              The <b>background</b> is fitted inside the screen, 320 by 224 pixels, in up to 13 colours of its own. The
              colours of the &quot;Press [ or ] to page&quot; text, the team banners, the lettering and the bracket stay as
              they are, and so does the colour behind the picture. A very detailed picture is simplified to fit, and leaves
              the in-game banners less room to change, as this screen loads both.
            </li>
            <li>
              The <b>cup</b> is fitted inside 64 by 144 pixels, standing at the bottom, in up to 15 colours. Parts that are
              see-through in your picture show the background.
            </li>
            <li>
              Each has its own button to export it as a PNG and to put back the original. Tested in the game by the NHL94
              Match Viewer project.
            </li>
            <li>
              The <b>cup in the game</b> is the one a player of the winning team skates with after the last game of the
              finals: 8 small pictures, one for each way they face. Export them, draw over them and import the picture
              again, the same size. The new drawing stays inside the 8 by 8 squares the old one uses. The cup is drawn in
              the ice colours, the player in the team&apos;s. Tested in the game by the NHL94 Match Viewer project.
            </li>
          </ul>
        </li>
        <li>
          <b>Main menu background</b> (SNES): the picture behind the Game Setup screen, over the pattern the game's other
          menus share. Import a picture of your own and it is fitted inside the screen, 256 by 224 pixels, in 15
          colours of its own plus the pattern's. A very detailed picture is simplified to fit. The parts the logo boxes
          and team names always cover are left to the pattern. On the original game and the 32-team builds. Tested in the game by the NHL94 Match Viewer project.
        </li>
        <li>
          <b>Title screen picture</b> (Genesis, NHL 94 and NHL '95): the picture on the title screen, under the NHL
          shield, NHLPA logo and lettering that slide in and the credits. Import a picture of your own and it is fitted
          inside the screen, 256 by 224 pixels, in up to 33 colours of its own (NHL '95: 42) plus the colours of the shield, logo and lettering (NHL '95: the lettering).
          Detail is kept. <b>Export as PNG</b> saves the picture to edit, and{' '}
          <b>Put back the original</b> puts the game's own back. <b>Add a logo…</b> paints a PNG of your own into the
          picture, at the top left, centre or right. On NHL 94 you can also change the "NHL Hockey 94" lettering: type
          your league's name and choose <b>Put in this text</b>, draw it with <b>Edit the lettering…</b>, or import a PNG.
          Tested in the game by the NHL94 Match Viewer project.
        </li>
      </ul>

      <h3 id="help-music">Music</h3>
      <p>
        The <b>Music</b> page has the game's music: the organ songs the teams choose from, the game's other music, and
        on the Genesis each home team's pre-game song and goal sound. Which songs a team's organ plays is on the team's own page,
        under <b>Organ songs</b>: a song (or <b>Random</b>) for each of six moments of its home games, such as a home
        goal, a home power play and late in the third period, with <b>Play</b> to hear each. Every team's at once
        are a table on <b>Spreadsheet files</b>, and <b>Import a team</b> brings a team's songs from another ROM.
      </p>
      <ul>
        <li>
          <b>Organ songs</b> (Genesis; for NHL '95 see its own section): the songs the organ plays, which each team's page chooses from.{' '}
          <b>Play</b> gives a rough idea of a song in the browser (the console's organ sounds different); while it
          plays, a bar under the list shows where it is, which you can drag to move about the song, and a volume,
          which this browser remembers. The same bar is on each team's page, under its songs.{' '}
          <b>Export MIDI</b> saves it as a MIDI file, and <b>Replace</b> puts a MIDI file of your own in its place:
          <ul>
            <li>every note is played on the game's organ, at most four at once (the rest of the console's sound is
            kept for the sound effects); where more sound at once, the highest are kept, as the tune is usually on top;</li>
            <li>drums are left out, and notes too low or too high are moved by octaves into the game's range;</li>
            <li>every team with that song in one of its slots plays the new one, which the team pages name;</li>
            <li><b>Put back the original</b> restores the game's song.</li>
          </ul>
          <b>Used by</b> shows which teams have each song in a slot,
          and whether Random picks from it; the list above it names the songs no team uses, which are the best ones
          to replace. Tested in the game by the NHL94 Match Viewer project.
        </li>
        <li>
          <b>Game music</b> (NHL '95): its title music (the title screen, the credits and the main menu), end of period
          music and scouting report music (also the playoff and Stanley Cup screens) are played, exported and replaced
          as NHL 94's below, on NHL '95's own instruments: a plucked bass, a brass swell, a mellow horn, a mallet (short
          notes only: it fades fast), a sustained lead, a whistle and the square wave.
          <ul>
            <li>
              Give each instrument one part. Each plays one note at a time, but for the square wave, which plays three.
              Of a chord on the others, the highest note is kept (the lowest on the bass).
            </li>
            <li>The drum channel plays on the game's kick, toms, snare and hi-hats.</li>
            <li>
              At most six instruments sound at once, the kick and the snare among them, besides the square wave. The drums
              and the bass are kept first.
            </li>
          </ul>
          Tested in the game by the NHL94 Match Viewer project.
        </li>
        <li>
          <b>Game music</b> (NHL 94 Genesis): the game's three other pieces: the title music (the title screen
          and the main menu), the end of period music (between periods, the pause menu and the playoff screens) and the
          scouting report music. <b>Play</b> gives a rough idea of one, without its drums; the console's synthesizer
          sounds quite different. <b>Export MIDI</b> saves it as a MIDI file, each part on its own channel and the drums
          on the drum channel. <b>Replace</b> puts a MIDI file of your own in its place. Before it goes in you choose
          what each of the file's parts plays on: up to six on the game's instruments (a plucked bass, a whistle-like lead,
          synth brass, a soft pad, an organ and others, named as the NHL94 Match Viewer project heard them), and the drum
          channel on the game's kick (for bass drums) and hit (for the rest), or any part left out. At most five notes
          sound at once, the kick and the bass kept first; a file much louder than the game's own music is played more
          quietly, so that it does not distort; a rest at the file's end is kept; and the new piece plays again from its
          start when it ends, as the game's own do. <b>Put back
          the original</b> restores the game's piece. Tested in the game by the NHL94 Match Viewer project.
        </li>
        <li>
          <b>Game music</b> (SNES): the title music, the menu music (the main menu, and between periods early in the
          playoffs) and the playoff music. <b>Play</b> plays one on the game's own instruments; <b>Export MIDI</b>{' '}
          saves it as a MIDI file, each part on a track of its own named as the game names it (such as "BASS" or
          "HORN (L)"), and the drums on the drum channel. <b>Replace</b> puts a MIDI file of your own in its place.
          <ul>
            <li>
              Before it goes in you choose what each of the file's parts plays on, or leave it out: one of the game's own
              instruments (the bass, brass, chugging, distorted and power guitars, organ, orchestra hit, timpani and
              others), shown with how many notes each can play at once. The drum channel plays on the game's drums (kick,
              snare, hi-hats, toms, crash and cowbell). Where an instrument has a left, centre and right, you choose the
              side too.
            </li>
            <li>
              At most eight notes sound at once, drums included, and each instrument has its own limit. Where there are
              too many, the drums are kept first, then the bass, then the higher notes.
            </li>
            <li>
              Notes too low or too high for an instrument move by octaves, and each part is as loud as the game's own
              parts on that instrument. A part on the organ is played twice, a moment apart, as in the playoff music.
            </li>
            <li>
              The piece plays again from its start when it ends, with the file's rests at both ends kept. If the file has
              a loop marker, as the game's own exported files do, it plays again from there.
            </li>
            <li>A piece exported and put back sounds as it did, each part on its own side.</li>
            <li>
              A new piece needs free room in the ROM. The original game has room for a piece of about 1,200 notes (the
              playoff music has 700, the title music 1,700). A 1 MB ROM with too little room grows to 2 MB, as it does
              for the fighting. The 2 MB builds have plenty.
            </li>
            <li>
              <b>Put back the original</b> restores the game's piece and frees the room. A ROM grown for the music
              stays 2 MB.
            </li>
          </ul> Tested in the game by the NHL94 Match Viewer project.
        </li>
        <li>
          <b>Organ songs</b> (SNES): the same, for the songs the teams and the random picks use. <b>Play</b> plays
          one on the game's own organ. A new song plays
          on the game's two organ sounds, one on each side, at most four notes at once, as the game's own songs do.
          Every team that had the old song gets the new one. Tested in the game by the NHL94 Match Viewer project, on
          the original game and McMarkis's 32-team builds.
        </li>
        <li>
          <b>Pre-game songs</b> (Genesis, NHL 94 and NHL '95): the music each home team's matchup screen plays before
          a game, in place of the game's own: a piece of the game's music, an organ song (it plays once, about 20
          seconds, then the screen is quiet) or silence. <b>Every team the game's own music</b> puts it all back. Tested in the game by the NHL94 Match Viewer project.
        </li>
        <li>
          <b>Goal sounds</b> (Genesis, NHL 94 and NHL '95): the sound a goal makes in place of the goal siren, chosen
          for each home team's own goals, and one for every visiting team's goal: the siren, the end of period horn, the
          crowd cheering or no siren (a home goal still gets the crowd's own cheer, and a visitors' goal its boo). <b>The goal siren
          for every goal</b> puts it back. Tested in the game by the NHL94 Match Viewer project.
        </li>
      </ul>

      <h4 id="help-midi">Preparing a MIDI file for an organ song</h4>
      <p>
        Any ordinary MIDI file can be imported, but the game's organ is a simple instrument, so a file made for it
        sounds best. In short: a clear tune with a few chords under it, 10 to 30 seconds long.
      </p>
      <ul>
        <li>
          <b>The file:</b> a standard MIDI file (<code>.mid</code>), as music programs save them. The rare kinds that do
          not work, such as a file holding several separate songs, are refused with a message saying so.
        </li>
        <li>
          <b>Length:</b> the game's own songs last 10 to 30 seconds, and that suits it best: a goal, a faceoff or the
          end of a period starts another song and stops the one playing. A longer song plays until then.
        </li>
        <li>
          <b>Notes at once:</b> the organ plays at most four in NHL 94 and on the SNES, seven in NHL '95. Where more sound at once, the highest are kept and the
          lowest cut short or left out, so keep the tune on top and the chords under it, and leave out pads, strings
          and other held notes that would crowd it. The message after importing says how many notes were affected.
        </li>
        <li>
          <b>Instruments:</b> every note is played on the organ, whatever instrument the file gives it. Drums (MIDI
          channel 10) are left out, as the organ has none.
        </li>
        <li>
          <b>Range:</b> notes too low or too high for the organ move up or down by octaves: on the Genesis the range is
          C0 to B6 (MIDI 12 to 95), in NHL '95 C1 to C6 (MIDI 24 to 84), on the SNES D1 to G5 (MIDI 26 to 79). A tune
          near middle C (MIDI 60) is safe on all three.
        </li>
        <li>
          <b>Timing:</b> tempo and its changes are followed. Very fast runs and trills may blur. The sustain pedal, pitch bends and other controls are ignored: give each note its
          full length in the file.
        </li>
        <li>
          <b>Loudness:</b> on the Genesis, a note's velocity sets its volume (the game's own songs use about 105 in
          MIDI terms); on the SNES every note plays at the game's own volume.
        </li>
        <li>
          <b>Name:</b> the song is named from the file's track name, or else from the file name, and the team pages
          show it by that name.
        </li>
        <li>
          <b>Where to make one:</b> a free music notation program, such as MuseScore, can write out a tune from sheet
          music and save it as MIDI. <b>Export MIDI</b> gives any of the game's songs as a starting point, to change in
          such a program and import again.
        </li>
        <li>
          <b>Or edit it here:</b> <b>Edit</b>, beside each song and piece of game music that can be replaced, opens it in the music editor:
          its notes on a piano roll, to move, add, delete, transpose, make louder or quieter, speed up or cut short. Red
          marks where more notes sound at once than go in, and <b>Play</b> plays it as it would go in (on the SNES on the
          game's own instruments). <b>Open a MIDI file</b> there edits a file of your own first. It then goes in as a
          MIDI file would with Replace.
        </li>
        <li>
          <b>Try it:</b> <b>Play</b> gives a rough idea in the browser (the console's organ sounds different), and
          the downloaded ROM in an emulator gives the real thing.
        </li>
      </ul>

      <h3 id="help-hacks">Hacks</h3>
      <p>
        The <b>Hacks</b> page changes how the game itself plays, where every other page changes its teams and
        settings. Each hack is explained beside its setting, with where it came from: smozoma's program smozROM
        (built in with their permission), guides posted on the NHL94 forums, and the NHL94 Match Viewer project, which
        found most of the fixes and tested every hack marked as tested in the game. The page shows what the ROM has
        now, which for a league ROM is often several hacks already. Set what you want and press <b>Apply</b>. Nothing
        changes until you do, the box above the button lists exactly what will, and one Undo takes it all back.
      </p>
      <p>
        You can look at other pages before you apply. Your choices are kept, a bar along the bottom of the Hacks page
        shows how many are waiting, with its own Apply, and every other page shows a reminder with a way back.{' '}
        <b>Download ROM</b> and <b>Download patch</b> offer to apply them first.
      </p>
      <p>
        Other work set up but not finished is kept the same way: a MIDI file loaded for the game music but not put
        in, players selected on <b>Trade</b> but the trade not made, a change set up on <b>Bulk changes</b> but not
        applied, and a team chosen on <b>Import a team</b> but not imported. A thin bar on the other pages lists what is waiting, and a
        download asks whether to go ahead without it.
      </p>
      <p>
        The hacks are in groups, the same in the same order on all three Hacks pages (NHL 94 on the Genesis and the
        SNES, and NHL '95) and on the hack sheets: <b>Fixes</b> for the game's bugs, <b>Statistics</b>,{' '}
        <b>Ratings</b>, <b>Rules</b> (ties and overtime first, then the clock and penalties, then icing),{' '}
        <b>Fighting</b>, <b>Energy and injury risk</b>, <b>Goalies</b>, <b>Skating and the puck</b>,{' '}
        <b>Edit Lines and controls</b>, <b>Looks and sound</b>, and on the Genesis <b>Legacy hacks</b> kept for league
        ROMs that have them. The links at the top of the page jump to each. Each option the recommended fixes turn
        on is marked <b>Recommended</b>.
      </p>
      <p>
        <b>Turn on the recommended fixes</b>, at the top of NHL 94's two Hacks pages (NHL '95's has no such button), sets
        the bug fixes recommended for every league; then press Apply to put them in.
      </p>
      <ul>
        <li>
          On the Genesis:
          <ul>
            <li>checking: the repeated checks fix (the weight bug fixes are left as they are set);</li>
            <li>
              statistics: the second-assist, one-timer assist and regained-puck assist fixes, counting stick deflections
              as shots, the improved three stars, time on ice, giveaways and takeaways, blocked shots, posts and, with
              fighting, the Fights page;
            </li>
            <li>
              ratings: the Aggression, power play and penalty kill, and comeback bonus fixes, and the hot and cold bonuses
              set to <b>Edit Lines matches players</b>;
            </li>
            <li>
              play: the rocket pass, runaway speed, one-timer open net and computer forwards' awareness fixes, the
              computer centres' defence, goalie turning, bottom goalie's stick and bottom net shot aim fixes;
            </li>
            <li>
              penalties: both penalty shot fixes, the short-handed lineup and line change freeze fixes, B-checks with
              penalties off tripping as with penalties on, and calls during a delayed penalty;
            </li>
            <li>
              crashes and looks: the Stars of the Game crash, faceoff freeze, matchup pictures colour and faceoff
              fade-in fixes;
            </li>
            <li>the speed-up, for fewer slowdowns.</li>
          </ul>
          There are two improved three stars, for line changes on and off. You get the one for how the ROM's main menu
          starts, and a ROM that already has either keeps it.
        </li>
        <li>
          On the SNES:
          <ul>
            <li>
              statistics: the second-assist and regained-puck assist fixes, counting stick deflections as shots, the
              bodycheck counts with their column in Player Stats, the stars fix for teams of 26, posts counted for the
              right team, giveaways and takeaways and blocked shots with their pages, and the improved three stars;
            </li>
            <li>ratings: the power play and penalty kill, and comeback bonus fixes;</li>
            <li>
              controls: defence control on from the start, and the fixes for B while checking or bursting, L and R while
              busy, and one-timers and shots that never fire;
            </li>
            <li>
              play: the computer forwards' awareness fix, the goalie poke check reaching the ice, no icing within the
              crease, timeouts resting both teams and, on the SA-1 builds, the computer goalie save fix and the SA-1
              timing fixes with their puck friction part;
            </li>
            <li>
              penalties: the penalty shot, extra attacker, return from the penalty box and penalty freeze fixes, and
              B-checks with penalties off tripping as with penalties on;
            </li>
            <li>skipping both intros, and Line Changes kept after a shootout.</li>
          </ul>
        </li>
        <li>
          Left for each league to choose: Faceoffs on the dots (a choice between eras), every option, and the fixes
          not marked Recommended. Among those are three fixes leagues may not want: the Genesis pulled-goalie
          sniping fix (a quirk some leagues like), the SNES hot and cold bug fix (players play lower than people are
          used to) and the SNES Y button fix (a habit people expect). Others include the Genesis computer goalie
          pull fix, hybrid icing and the SNES open net shot fix.
        </li>
      </ul>
      <p>
        <b>Copy this ROM's hacks for Discord</b> copies a Discord post for the league's owners listing every hack
        this ROM has (everything that differs from the original game), each explained in plain words, and shows it
        below the button. Discord allows 2,000 characters a message, so a long list comes as several messages, each
        with its own copy button. Turn off <b>explain each hack</b> for just the names.{' '}
        <b>Download hack sheet</b> saves a page explaining, in plain words for the owners, what each of those hacks
        means for how the game plays, to open, print or share. If the ROM has score box logos, the post and the sheet
        say so too, under Pictures.
      </p>
      <p>
        <b>Copy hacks from another ROM…</b>, beside Apply, sets every choice on the page to match another ROM, for
        a league that wants the same hacks in all its ROMs. It is on NHL 94's Hacks pages only (Genesis to Genesis,
        SNES to SNES); NHL '95's page has no such button. The other ROM is only
        read. The list above Apply then shows what would change; press Apply to make it so. A hack that either ROM
        has replaced with other code, or has in an old version that cannot be added again, is left as this ROM has
        it, and listed below the buttons.
      </p>
      <p>
        If a ROM has an earlier version of a hack (NOSE4Web's own from before a fix, or NHL94SNESVault's), the hack
        shows as on, with <b>This ROM has an earlier version of it</b> and what changed. Its button puts in NOSE4Web's
        current version, leaving every other hack as it is; Undo puts the earlier one back. A hack shown greyed out
        is different: the ROM has other changes in that spot, so NOSE4Web leaves it alone. If you think it is a
        version NOSE4Web should know, send the ROM to whoever looks after NOSE4Web.
      </p>
      <ul>
        <li>
          <b>Weight bug and C-then-B fix</b>: fixes the weight bug, where a light skater you control knocks down
          anyone two or more weight steps heavier, and the C-then-B check, where pressing C then B just before
          contact lets the computer judge the hit for you. With the fix every check is judged the same fair way: the
          heavier checker does better, and switching away gains nothing. Your checks against players your own weight
          or lighter get easier than they were. Leave smozoma's legacy weight bug fix off with it. An earlier version
          of this fix, still recognised in ROMs that have it, gave the computer's checkers the weight bug too. Found
          by the NHL94 Match Viewer project.
        </li>
        <li>
          <b>Second-assist bug fix</b> (all three games): gives the assist the original game leaves out when two
          players pass back and forth before a goal.
        </li>
        <li>
          <b>Count stick deflections as shots</b> (with the statistics, all three games): in the original game a
          hard low shot the goalie knocks away with their stick does not count as a shot on goal, so shots along the
          ice go missing from the totals. With this on it counts, for the shooter and their team and against the
          goalie: about 2 more shots on goal a game. On the SNES hard high shots knocked
          away by the stick or glove count too: up to about 4 more a game. Only the statistics change.
        </li>
        <li>
          <b>Bodycheck statistics:</b> counts each player's checks and shows them in Player Stats as Chk, in place
          of penalty minutes.
        </li>
        <li>
          <b>Plus-minus statistic:</b> kept for every player but not shown by the game. It is there for tools that
          read save states.
        </li>
        <li>
          <b>Time on ice in Player Stats</b> (Genesis): the game counts each player's time on ice but never shows it.
          This adds a Time On Ice page to Player Stats, showing G, A, Pts and the time. It comes after Penalty
          Minutes, or after the Giveaways, Takeaways, Blocked Shots and Fights pages when those are on.
          The other pages are unchanged. On the SNES, <b>Time on ice for each player</b> counts it, for tools that read
          save states too, and <b>Time on ice in Player Stats</b> adds the page (McMarkis's builds have both already).
        </li>
        <li>
          <b>Giveaways and takeaways</b> (all three games): counts each player's, with pages of their own in Player
          Stats and each team's totals in Game Stats. Tested in the game by the NHL94 Match Viewer project.
        </li>
        <li>
          <b>Blocked shots</b> (Genesis and SNES): counts each skater's blocked shots, a shot by the other team that hits
          their body, and shows them on a Blocked Shots page in Player Stats. Game Stats shows each team's total too when
          giveaways and takeaways are off. On the SNES the counts, the Game Stats row and the Player Stats page are
          three options. Tested in the game by the NHL94 Match Viewer project.
        </li>
        <li>
          <b>Posts</b> (NHL 94 Genesis): counts each team's shots off the post or the crossbar and shows them in Game
          Stats as Posts, after Shots. With it on, Game Stats can also show Give/Takeaways and Blocked Shots together.
          The box-score QR code and save states hold the counts. Tested in the game by the NHL94 Match Viewer project.
        </li>
        <li>
          <b>Shot map</b> (NHL 94 Genesis): Shot Map in the pause menu, between periods and after the game shows where each
          shot was taken: goals, saves, missed and blocked shots, with each team's counts. Left and Right step through
          the periods. Tested in the game by the NHL94 Match Viewer project. NHL '95 has it too, as SHOT MAP on the
          pause menu's STATS tab, tested in the game too.
        </li>
        <li>
          <b>Shot map</b> (NHL 94 SNES): the same, as Shot Map in the pause menu, between periods and after the game,
          in the 1 MB game and McMarkis's 2 MB and SA-1 builds. Tested in the game by the NHL94 Match Viewer project.
        </li>
        <li>
          <b>Three stars:</b> a fuller way of choosing them, in one version for playing with line changes off and
          one for line changes on. It counts checks only with bodycheck statistics on.
        </li>
        <li>
          <b>Intermission report</b> (all three games): between periods and at the end of the game, the ticker box
          shows up to three pages of facts about the game in NHL 94 on the Genesis (six facts), two pages (four facts)
          in NHL '95 and on the SNES. NHL '95 has no ticker, so there the menu's box shows them before the menu. Not
          shown in a shootout. Tested in the game by the NHL94 Match Viewer project.
        </li>
        <li>
          <b>Penalty minutes and checks on the player cards</b> (Genesis NHL 94): a skater's card also shows their
          penalty minutes and checks this game. With bodycheck statistics on it shows the checks only.
        </li>
        <li>
          <b>Rating scale:</b> ratings from 0 to 15 in place of 0 to 6, with overall rating formulas made for
          them.
        </li>
        <li>
          <b>Hot and cold bonuses:</b> what becomes of the bonuses that make a player hot or cold for a game.
          They are explained below.
        </li>
        <li>
          <b>Base weight:</b> the weight a player's lowest weight value stands for, from 102 to 152 pounds. Type a
          season's year to get the weight smozROM suggests for it.
        </li>
      </ul>
      <p>
        <b>Hot and cold bonuses.</b> Before each game, the game makes every player a little hot or cold: a small
        bonus or penalty on top of the ratings you set, which are not changed. It keeps two sets of these. One is
        used on the ice, where a player has a single bonus for all their attributes, so they are hot or cold in
        everything at once. The other is shown in the ratings on the Edit Lines screen, with a separate bonus for
        each attribute. The two do not agree, so in the original game Edit Lines does not tell you who is really
        hot. There are five choices:
      </p>
      <ul>
        <li>
          <b>As the original game has them:</b> the two sets stay as they are, and you have to feel who is hot.
        </li>
        <li>
          <b>No bonuses:</b> nobody is hot or cold. Every player plays to their ratings every game, and Edit Lines
          shows the plain ratings. This suits a league that wants an even contest.
        </li>
        <li>
          <b>Bonuses not shown in Edit Lines:</b> players are still hot or cold on the ice, but Edit Lines shows
          the plain ratings. Nothing misleads you, but nothing tells you who is hot either.
        </li>
        <li>
          <b>Players match Edit Lines:</b> on the ice, each player gets the bonuses Edit Lines shows. What you
          see is what you get, and a player can be hot in one attribute and cold in another.
        </li>
        <li>
          <b>Edit Lines matches players:</b> Edit Lines shows the bonus each player really has. What you see is
          what you get, and a player is hot or cold in everything at once.
        </li>
      </ul>
      <p>
        None of the choices fixes the ratings the announcer gives before a game. If your league is happy with
        how its ROM plays now, leave this as the ROM has it.
      </p>
      <p>
        Changing the <b>rating scale</b> converts every player's ratings so that each plays as they did: 0, 1, 2, 3,
        4, 5, 6 become 0, 3, 5, 8, 10, 13, 15, and going back converts them again. Changing the{' '}
        <b>base weight</b> moves each player to the step nearest the pounds they weigh, which can be up to 4 pounds
        out. Free agents and a season's starting point are converted with the teams, and the Reset buttons go back
        to the opened ROM's players on the new scale. Overall ratings read differently on the two scales.
      </p>
      <ul>
        <li>The Changes page and the change report list hacks you have changed under <b>Hacks</b>.</li>
        <li>
          A project file carries the ROM's hacks. Opened over a ROM without them, it puts them in first and says
          so.
        </li>
        <li>
          Import a team converts ratings and weights when the other ROM is on a different scale or base weight.
        </li>
        <li>
          Some league ROMs carry an earlier version of the bodycheck statistics, or an earlier, simpler weight bug
          fix. Each is kept as it is unless you choose On, which replaces it with the current version, or Off.
        </li>
        <li>
          With 0 to 15 ratings, "Edit Lines matches players" is not offered, as smozROM's version of that
          combination seems to be wrong. A ROM that already has it is shown as having it.
        </li>
        <li>
          NHL 94's Genesis Hacks page works on the original game, the 30-, 32- and 34-team ROMs, and league ROMs built on
          them. It is not offered for NHL 94: EVO.
        </li>
      </ul>
      <p>
        <b>More about some hacks.</b> Below are notes on some of the hacks, from several groups. Many are numbers
        the game uses, so change them a little at a time and try the result.
      </p>
      <ul>
        <li>
          <b>Power play and penalty kill fix</b> (in with the fixes): because of a bug, the game uses each team's
          power play and penalty kill ratings the wrong way round. The fix makes the game use them as intended, so
          existing rosters play as their makers meant, and the team page shows them that way round. A league that
          set the two by what the editor showed before should check them once the fix is in.
        </li>
        <li>
          <b>Repeated checks fix</b> (in with the fixes, NHL 94 Genesis): after a player knocks someone down, the
          original game ignores their later hits on the same skater until another hit lands somewhere on the ice. With
          the fix they only have to let the skater recover, for a second or two. Tested in the game by the NHL94 Match
          Viewer project.
        </li>
        <li>
          <b>Aggression bug fix</b> and <b>comeback bonus fix</b> (in with the fixes): two bugs found by the NHL94
          Match Viewer project. In the original game Aggression wraps round, so a 4 plays like a 1, and a 6 or a 3
          draws the most penalties; the fix makes it rise with the rating. It also affects goalies, whose glove
          rating GvL is stored in the same place: with the fix a goalie needs about 5 for the reaching glove save.
          The comeback bonus, for a team tied or behind in the third period, comes in the first half of the period
          when it is meant for the second; the fix puts it in the second.
        </li>
        <li>
          <b>Rocket pass fix</b> (in with the fixes, NHL 94 Genesis and NHL '95): because of a mistake in the game's arithmetic, many passes go
          nearly twice as fast as the passer's rating allows, and a pass to a teammate skating away close by can
          go faster still. With the fix, passes go at the speed the Pass Accuracy rating sets. The SNES game never had the bug.
        </li>
        <li>
          <b>One-timer open net fix</b> (NHL 94 Genesis, where it is recommended, and NHL '95): the game aims
          one-timers itself. When the goalie is out of position, it aims just under the crossbar, so many open-net
          one-timers sail over. The fix aims them at the middle of the net, as the game does with the goalie pulled;
          the computer's shots get the same aim. Many more open-net one-timers go in, and those with the goalie in
          position are unchanged. Tested in the game by the NHL94 Match Viewer project. The SNES has its own{' '}
          <b>Open net shot fix</b>, for the computer players' shots at an open net; people's shots there follow the
          D-pad.
        </li>
        <li>
          <b>Tied regular-season games</b> (Genesis): the original game ends a regular-season game still tied after
          overtime as a tie, while a playoff game plays more overtime until a goal. <b>Overtime until a goal</b>{' '}
          makes the regular season the same, each overtime as long as the regular season's (10:00, or the extra
          period length's overtime with that option); a game can run long, but never ends tied. <b>A shootout after
          one overtime</b> settles a game still tied after overtime with the game's own
          shootout: five shooters a side, then one each until a team is ahead. The winners get one goal more on the
          scoreboard, and the game ends as usual, with its stats and Stars of the Game. <b>A shootout after period
          3</b> does the same straight after regulation, with no overtime. The playoffs are unchanged. All three
          tested in the game by the NHL94 Match Viewer project.
        </li>
        <li>
          <b>Three-round shootout</b> (all three games; <b>The NHL shootout</b> on NHL '95): shootouts are three rounds, then
          sudden death, as in today's NHL, and end as soon as one team cannot catch up. Tested in the game by the NHL94
          Match Viewer project.
        </li>
        <li>
          <b>Penalty time</b> (all three games): how many seconds a player spends in the box for each penalty minute,
          60 in the original game. Each penalty keeps its minutes (set under Rule messages on the Game settings
          page), so at 30 a 2-minute minor lasts 1:00 and a major 2:30, to suit short periods. The penalty minutes in
          the statistics stay as they are.
        </li>
        <li>
          <b>Fighting penalty time</b> (all three games): how long a fight keeps each fighter in the box, in seconds of
          the game clock, whatever the penalty time; Off leaves a fight at its 5 minutes, timed by the penalty time. Both
          fighters get the same, so there is no power play. On the SNES it works with McMarkis's fighting
          builds and NOSE4Web's own fighting. Tested in the game by the NHL94 Match Viewer project.
        </li>
        <li>
          <b>Fights 4 on 4</b> (all three games, needs fighting on): what a fight leaves on the ice, however long its
          penalty is. Off, each fighter's team puts in a substitute and play stays 5 on 5; on, neither does, so play is
          4 on 4 until the two come out of the box. A player hurt in the fight is out for the game either way. With this
          on, when their time ends, a substitute comes out of the box for them on the Genesis, and on the SNES they play
          one last shift themselves. (No one is hurt in NHL '95's fights.) With this on, a power-play goal also lets out
          the player with the least time left. Tested in the game by the NHL94 Match Viewer project.
        </li>
        <li>
          <b>Fight momentum</b> (all three games, needs fighting on): the team whose player wins a fight gets +2
          Agility and +2 Speed for its skaters, not the goalie, for 90 seconds of play, on top of any crowd boost.
          On the SNES it is +1 of each, on its smaller rating scale, with NOSE4Web's fights or McMarkis's builds' own.
          The time runs only with the clock and carries over an intermission; another fight hands it on. Tested in
          the game by the NHL94 Match Viewer project.
        </li>
        <li>
          <b>One fight a game</b> (all three games, needs fighting on): a player who has fought cannot fight
          again that game. A hard hit with that player stays a hit. Tested in the game by the NHL94 Match Viewer project.
        </li>
        <li>
          <b>Late checks start fights</b> (all three games, needs fighting on): a player who checks the same opponent
          twice after a whistle starts a fight with them. Tested in the game by the NHL94 Match Viewer project.
        </li>
        <li>
          <b>Late checks can fight a penalized player</b> (NHL 94 Genesis, needs Late checks start fights): the late
          checks can also start a fight with a player who has a penalty coming, for injuring someone for example. The
          player skates to the box once and both penalties are called. Someone from the bench serves the one they had coming.
          Tested in the game by the NHL94 Match Viewer project.
        </li>
        <li>
          <b>Instigator penalties</b> (all three games, needs fighting on): which fights may give an extra minor to the
          team that started it: some fights, some but only after the whistle, every fight after the whistle (with none
          or some during play), or none. "Some" is about 1 fight in 4. The SNES and NHL '95 also have every fight. Tested
          in the game by the NHL94 Match Viewer project.
        </li>
        <li>
          <b>Fight injuries</b> (NHL 94 on both systems, needs fighting on): how often the loser of a fight is hurt: as
          in the fighting patch, half or a quarter as often, or never. Tested in the game by the NHL94 Match Viewer project.
        </li>
        <li>
          <b>Fighting</b> (Genesis): chaos's fighting patch, version 1.01, which brings NHLPA '93's fights into the
          game. Choose the main menu's starting setting for its new <b>Fighting</b> line: Off, On, or On - Arcade
          Mode (more fights); players can change it on the menu as usual. A fight needs enough hard checks first, and
          players whose fighting ratings (the second half of the H/F column) are high enough; in the original game
          few are, so a league that wants fights raises some. chaos's forum post "How fighting works in the NHL94
          fighting patch" explains it. It makes the ROM 3 MB, and saving still works; Genesis Plus GX plays it. It
          works on league ROMs too, keeping the league's main menu with the Fighting line added (chaos's own title
          screen, credits and player ratings are not copied). Head bleeding still works with it. Made by chaos, with
          McMarkis and AbdulBCRT (github.com/Chaos81/nhl94-patches, MIT licence, Copyright (c) 2025 Chaos81). Tested
          in the game by the NHL94 Match Viewer project.
        </li>
        <li>
          <b>Faceoffs on the dots</b> (in with the fixes, on all three Hacks pages): faceoffs as today's
          NHL rules have them. Since 2007–08 every NHL faceoff has been on one of the nine dots. The game follows the
          older rules, so many faceoffs (about 1 in 8, mostly after penalties) are in open
          ice, level with the nearest dots. With the fix every faceoff is on a dot: after a goal at centre; after a
          penalty in the offending team's end, on the side the puck was; otherwise at the nearest dot on the puck's
          side. A puck shot out of play is faced off where the player who last touched it was. When both teams take
          penalties the faceoff still moves out to the neutral zone, as before. Leave it off for the game's own
          faceoffs, closer to the rules of its day.
        </li>
        <li>
          <b>Faceoffs on the painted dots</b> (in with the fixes, NHL 94 Genesis): the game drops the puck 2 pixels
          inside the end-zone dots and 7 short of the neutral-zone dots. With this on, faceoffs are on the paint, with
          Faceoffs on the dots and Hybrid icing too. Found by Abdul Ahmad's NHL94Genesis project. Tested in the game
          by the NHL94 Match Viewer project.
        </li>
        <li>
          <b>Long names fit</b> (in with the fixes, NHL 94 Genesis): a name over 22 characters on the scoreboard's
          penalty line ran past the frame and left letters behind; it now shows as "12 J. Smith", then "12 Smith", then
          cut to fit. A long last name in the goal box ends with a full stop where the box ends. Found by Abdul Ahmad's
          NHL94Genesis project. Tested in the game by the NHL94 Match Viewer project.
        </li>
        <li>
          <b>Runaway speed fix</b> (in with the fixes, NHL 94 Genesis and NHL '95): now and then a skater you control shoots off
          at up to twice top speed and slides out of control for a second or two. It happens when you take over a
          skater while a pass is coming to them, when a player gets up from a fall into the boards, and when a
          one-timer misses the puck (about 8 times a game). The fix stops it in all three cases.
          Computer skaters still glide onto passes, and a skater you take over with a pass coming is now steered by
          you. Found by the NHL94 Match Viewer project. The SNES game does not have this bug.
        </li>
        <li>
          <b>Penalty shot table fix</b> (in with the fixes, NHL 94 Genesis and NHL '95): a foul on a skater on a breakaway can give
          a penalty shot, but the game mixes up the fouls, so every penalty shot is called and recorded as the wrong
          one (charging as slashing, slashing as roughing, and so on). The fix gives each foul its own penalty shot.
          Which fouls give penalty shots does not change: holding has no penalty shot in the game, and interference
          is never called on the puck carrier.
        </li>
        <li>
          <b>Penalty shot fixes</b> (in with the fixes, NHL 94 Genesis and NHL '95): a penalty shot stopped by a whistle it does
          not expect (the puck over the glass, the net knocked off) is taken all over again; with the fix the game
          goes on to a faceoff. And a puck shot over the glass just as the penalty shot is awarded can float through
          the net and the boards during the shot; with the fix it plays normally. Shootouts are unaffected.
        </li>
        <li>
          <b>Computer goalie pull fix</b> (in with the fixes, NHL 94 Genesis and NHL '95): in the last minute of the third period
          the computer pulls its goalie only when exactly two goals behind, never one. With the fix it pulls the goalie when
          one or two behind. It changes how the computer plays late in close games. While its goalie is out its
          shots in range go exactly where they are aimed, as anyone's do with the goalie pulled, unless the
          pulled-goalie sniping fix is on too.
        </li>
        <li>
          <b>Short-handed lineup fix</b> (in with the fixes, NHL 94 Genesis, where it is recommended, and
          NHL '95; the SNES does not have this bug): the game means every team to have at least three skaters, but with
          several players in the box it can lose a substitute, leaving two skaters, or even one. With the fix a team always has the skaters it should. It matters most with fighting on.
        </li>
        <li>
          <b>Line change freeze fix</b> (in with the fixes, NHL 94 Genesis, where it is recommended, and NHL '95): with line changes on, the
          original game can freeze for good if a penalty is called just as a player of that team hops over the boards.
          It is very rare. With the fix play goes on as it should. Found by the NHL94 Match Viewer project. Tested in
          the game by the NHL94 Match Viewer project.
        </li>
        <li>
          <b>Matchup pictures colour fix</b> (in with the fixes, NHL 94 Genesis): on the scouting report&apos;s matchup
          screen a new picture can show for a few frames in the last picture&apos;s colours, or half loaded. With the fix
          each picture appears whole, in its own colours. Found by Abdul Ahmad&apos;s NHL94Genesis project. Tested in
          the game by the NHL94 Match Viewer project.
        </li>
        <li>
          <b>Faceoff fade-in fix</b> (in with the fixes, NHL 94 Genesis): after a whistle the faceoff starts fading in
          before it is drawn, so the first frames can show the last play or a rink with no players, and the camera
          slides while it fades in. With the fix the screen stays black a moment longer and fades in on the finished
          faceoff. Found by Abdul Ahmad&apos;s NHL94Genesis project. Tested in the game by the NHL94 Match Viewer
          project.
        </li>
        <li>
          <b>Return from the penalty box fix</b> (in with the fixes, SNES, recommended; the Genesis games have it in the
          Short-handed lineup fix): with three or more of a team's players in the box, a player can come out when the team already has
          six on the ice, and often takes the place of a net. With the fix they go to the bench. 3 on 3 or 4 on 4
          overtime always turns it on.
        </li>
        <li>
          <b>Pulled-goalie sniping fix</b> (in with the fixes, NHL 94 Genesis and NHL '95; an option, a matter of taste, since some
          leagues like the sniping): whenever a team's own goalie is off the ice, on a delayed penalty or pulled late
          in a game, the original game makes every one of its shots in range go exactly where it is aimed. With the
          fix those shots are no more accurate than usual. Shots at an empty net already are. The SNES does not have
          this bug.
        </li>
        <li>
          <b>Computer forwards' awareness fix</b> (with the fixes, all three games; recommended on NHL 94, Genesis and SNES): computer
          forwards on offence react at the pace of their Defensive Awareness, where every other computer skater on
          offence uses Offensive. Whether that was meant is not known. With this on they use Offensive. A small
          change for most players.
        </li>
        <li>
          <b>Computer centres' defence fix</b> (with the fixes, NHL 94 Genesis, where it is recommended, and NHL '95): a computer centre defending outside their own zone is meant to stand halfway between the puck
          and their own slot. At one end of the rink the original game mirrors the spot, so they drop back as the puck
          goes up the ice and come out as it comes at them. Teams change ends each period, so each team has it every
          other period. With this on they cover the right spot at both ends. In NHL '95 it only matters while the
          puck is loose. Found by chaos. The SNES does not have this bug. Tested in the game by the NHL94 Match Viewer project.
        </li>
        <li>
          <b>Goalie turning fix</b> (with the fixes, NHL 94 Genesis, where it is recommended, and NHL '95): a computer goalie turning to follow the puck is meant never to turn round
          through their own net. At the bottom net the original game misses one case, so when the puck goes right to
          left behind their goal line they turn the long way, facing into their net for a moment. With this on they turn
          the short way, as the top goalie does. Found by NOSE4Web and the NHL94 Match Viewer project. Tested in the game by the NHL94 Match Viewer project.
        </li>
        <li>
          <b>Bottom goalie's stick fix</b> (with the fixes, NHL 94 Genesis; recommended): the bottom goalie's stick sits
          in a slightly different place from the top goalie's, so low shots get past that goalie a little more often
          (about 3% more goals against a computer goalie). With this on, in their ready stance and glove saves their stick sits where the top goalie's does.
          Found by NOSE4Web and the NHL94 Match Viewer project. Tested in the game by the NHL94 Match Viewer project.
        </li>
        <li>
          <b>Stick reach fix</b> (NHL '95; an option): a bug in
          NHL '95 makes every stick reach the puck in a square instead of a circle, and the shorter reach meant for just
          after a pass never applies, so sticks pick up loose pucks very easily. With this on they reach in a circle, as NHL 94 has
          it: quick steals of loose pucks fall by about 40%. Found by NOSE4Web. Tested in the game by the NHL94 Match Viewer project.
        </li>
        <li>
          <b>Skaters block the puck</b> (NHL '95; an option): a bug in NHL '95 means a puck never bounces off a skater's body, so only sticks and goalies stop it. With this
          on skaters block shots and passes, as in NHL 94: about 12 more blocks a game. Found by NOSE4Web. Tested in the game by the NHL94 Match Viewer project.
        </li>
        <li>
          <b>Bottom net shot aim fix</b> (with the fixes, NHL 94 Genesis, where it is recommended, and NHL '95): shots at the bottom
          net miss by a little less than at the top net, so they go in a little more often (under 1%). With this
          on both nets are the same. On Genesis NHL 94, together with the stick fix, this evens out most of the extra goals at the bottom
          net that league records show. Tested in the game by the NHL94 Match Viewer project.
        </li>
        <li>
          <b>Crowd bonus fix</b> (with the fixes, NHL 94 Genesis only; an option): the crowd's boost to skaters (+2 Agility,
          +2 Speed and more) is meant to come only when the crowd meter is past its record, but because of a bug it
          is on all the time. With this on it follows the meter, which is past its record about three quarters of
          the time.
        </li>
        <li>
          <b>Five-hole blind spot fix</b> (with the fixes, NHL 94 Genesis and NHL '95; an option, a matter of taste): in the
          butterfly and some kick saves there is a gap where a flat puck touches neither the goalie's stick nor their
          body, and slides through their legs. With this on their body stops it as anywhere else. A small change: it
          stops the odd five-hole goal.
        </li>
        <li>
          <b>Goalie hold time:</b> seconds a goalie may hold the puck before the whistle, 2.33 in the original
          game. 0 means no whistle.
        </li>
        <li>
          <b>Goalie hold after a dive catch:</b> seconds a goalie who catches the puck in a dive may hold it after they
          get up, before the whistle: only 0.08 in the original game, so the puck must be passed or dropped at
          exactly the right moment. Every goalie, the computer's too. Tested in the game by the NHL94 Match Viewer project.
        </li>
        <li>
          <b>Goalie range to each side</b> and <b>up the ice:</b> how far a goalie you control can roam without the
          puck. The original game has 36 to each side and 231 from centre ice; several league ROMs have 40 and 224, a
          little more room each way. For scale, about 3 units make a foot: the rink is about 260 wide, the goal line
          is 268 from centre ice and the blue line about 88.
        </li>
        <li>
          <b>Goalie whistle line:</b> how far from centre ice a goalie you control may skate before play is
          whistled, 170 in the original game. A smaller number lets them go farther. Without the puck they are kept in
          their range, so in practice it is the line they may carry the puck to.
        </li>
        <li>
          <b>Unlimited stamina</b>, <b>energy lost on the ice</b> and <b>energy gained on the bench:</b> for games
          with line changes on. The original game takes 33 and gives back 9.
        </li>
        <li>
          <b>Speed burst:</b> the push the C button gives to a player without the puck. 0 keeps the original game's, which is 32 for a fresh
          player and less for a tired one; any other number is the push for everybody.
        </li>
        <li>
          <b>Stopping and turning:</b> how quickly a skater stops when they reverse, 150 in the original game.
        </li>
        <li>
          <b>Real-time clock:</b> the game clock, penalty clock and penalty shot clock count real seconds; in the
          original game they run two and a half times as fast. Periods then last as long as they say, so set
          shorter ones in Game settings. People who have played this way report that the penalty clock can skip
          now and then.
        </li>
      </ul>
      <p>Some of the other options (each is explained beside its setting on the Hacks page):</p>
      <ul>
        <li>
          <b>One-timer assist fix</b> (Genesis and NHL '95) and <b>regained-puck assist fix</b> (all three games), in with
          the fixes: assists the original game leaves out, after a one-timer and when a player wins the puck back
          themselves and passes to the scorer.
        </li>
        <li>
          <b>Clutch time</b> (all three games): in the last 2:00 of a close third period, everyone on the ice plays half
          a rating point better.
        </li>
        <li>
          <b>Choppy ice</b> (all three games): the puck slows a little more as each period wears on, and the ice is fresh
          again after each intermission.
        </li>
        <li>
          <b>Organ music after a pause</b> (all three games): the organ carries on with its song, instead of staying
          quiet.
        </li>
        <li>
          <b>Replay after a goal</b> (all three games): the instant replay shows the last few seconds once by
          itself. Any button skips it.
        </li>
        <li>
          <b>Injuries</b>: as in the original game; <b>never</b> (a hit is only a fall); <b>the penalty, but no
          injury</b> (the hit is still called and the player lies down about ten seconds before they skate on); every
          injury lasting the period, or the whole game; or <b>a long fall instead</b> (a hit that would injure keeps
          the player down about 5 seconds, then they play on, with no injury and no penalty; not with head
          bleeding).
        </li>
        <li>
          <b>Random names for injury penalties</b> (NHL 94 Genesis): a hit that injures is called Roughing, Elbowing,
          Kneeing or Boarding, picked at random, with the same minutes.
        </li>
        <li>
          <b>Referee strictness</b>: from very lenient (about half the calls) to very strict (about twice), for
          holding, hooking, tripping, charging, roughing and goalie interference. Everyone's Aggression still counts.
          Tested in the game by the NHL94 Match Viewer project.
        </li>
        <li>
          <b>Hot and cold range</b> (Genesis and NHL '95): how far hot and cold swing a rating.
        </li>
        <li>
          <b>No icing</b>: icing is never called.
        </li>
        <li>
          <b>Hybrid icing</b>: decided as the puck crosses the goal line, by which team's nearest skater is closer to
          the end-zone faceoff dots, as the NHL plays it (the original game plays touch icing).
        </li>
        <li>
          <b>The injured sit out the shootout</b>: with a shootout for tied regular-season games, a skater injured for
          the game takes no attempt. The next on the list shoots (if all five are out, the listed player shoots
          anyway).
        </li>
        <li>
          <b>3 on 3 or 4 on 4 overtime</b> (all three games), in the regular season or in every overtime. 3 on 3, as
          today's NHL plays: each team's goalie and its line's LW, C and RD. A penalty gives the other team an extra
          skater (4 on 3, 5 on 3). When it ends the teams play 4 on 4 until the next whistle. 4 on 4, as the NHL played
          from 1999 to 2015: the LD too. A penalty makes it 4 on 3.
        </li>
        <li>
          <b>Calls during a delayed penalty</b>: while one team has a penalty coming, the other can be called too.
          In the original Genesis game it cannot; the SNES game never had this bug.
        </li>
        <li>
          <b>B-checks with penalties off</b>: they trip as with penalties on, in all three games.
        </li>
        <li>
          <b>Goalie control delay</b>: how long B is held before you take the goalie.
        </li>
        <li>
          <b>Hold A to change lines and keep the puck</b> (NHL 94 Genesis): with line changes On, holding A opens the
          line change box without dumping the puck, as in NHLPA &apos;93. A tap of A still dumps it. The SNES game does
          this already, with Select, and NHL '95 with A.
        </li>
        <li>
          <b>Shootout shooters from Sc1</b> (all three games): the shootout's starting shooters come from each team's
          Sc1 line, not NLC.
        </li>
        <li>
          <b>Playoffs start in round 2</b> (all three games): new playoffs start with 8 teams, for a league too small
          for 16. <b>Fill the draws for round 2</b>, under Playoff draws on the Game settings page, makes the draws
          for it. On NHL '95 the playoffs at the end of a season are as before.
        </li>
        <li>
          <b>SA-1 timing fixes</b> (SNES): the SA-1 builds (McMarkis's 60 FPS ROMs, and those made from them) run the game twice as often as the original, so some
          things happen twice as fast. With this on, the puck's slowing, animations, the computer's checks and
          steals, the whistle for a stopped loose puck and energy run at the original's pace. Players also bump about
          as often and as hard as in the original, so there are fewer falls and checks. The faceoff swing keeps the SA-1's timing. McMarkis's newest builds have their own fixes for this, so it is not offered there.
        </li>
        <li>
          <b>Computer goalie save fix (SA-1)</b> (SNES, recommended): on the SA-1 builds, a goalie the computer plays often stands
          still for a puck moving to the right. With this it goes after the puck, as in the original game. Found by
          McMarkis, whose builds from 2 December 2026 have it already.
        </li>
        <li>
          <b>Penalty freeze fix</b> (SNES, recommended): a goal at the very moment a fight starts could stop the game for good, with
          the players skating on and the clock never running again. So could a goal with penalties waiting on both
          teams, though very rarely. With this on, play goes on. Found and tested in the game by the NHL94 Match Viewer
          project.
        </li>
        <li>
          <b>Line changes after a penalty shot</b> (SNES): with line changes on, the game gives nobody the line change
          box at the faceoff after a penalty shot, so both teams keep the lines they had until the next whistle. With
          this on, the box comes up as at any other faceoff. Found and tested in the game by the NHL94 Match Viewer
          project.
        </li>
        <li>
          <b>Stars fix for teams of 26</b> (SNES, recommended): when the home team has 26 players, the game never looks at the
          visitors for the Stars of the Game, so all three go to the home team, even when they lose. With this on, both
          teams are always considered. Tested in the game by the NHL94 Match Viewer project.
        </li>
        <li>
          <b>Edit Lines for fewer skaters</b>: for 1 on 1, 2 on 2 or 3 on 3 ROMs, so the game's Edit Lines shows only
          the positions used and no longer crashes. <b>Any skater at any position in Edit Lines</b>: the game's own
          line editor offers every skater for every position, and saved lines keep them. <b>Line change box
          time</b>: how long the line change box before a faceoff stays open. <b>Line names</b>: the names the game
          prints for the lines (Sc1, PP1 and so on), up to 3 letters each. <b>Line title on the player cards</b>: what
          the team's card calls the line it shows, which is always NLC.
        </li>
        <li>
          <b>Extra period length with its own overtime</b>: one ROM for two kinds of regular-season game. The main
          menu's Period Length gets an extra choice (set its length and text on the Game settings page), and games
          played at it get an overtime of their own, such as 99 minutes, as good as until a goal; the other lengths
          and the playoffs are as before. A league needing both no longer needs a separate ROM.
        </li>
        <li>
          <b>Hits and energy</b>, for games with line changes on: <b>energy lost when knocked down</b> and{' '}
          <b>when held or hooked</b>; <b>injury risk added by each knockdown</b>, with the most it can add; and{' '}
          <b>skating costs no energy</b> and the <b>energy a C-button burst costs</b>. The <b>Energy from hits
          only</b> button sets them so that only hits tire a player: three knockdowns leave a skater at the slowest
          speed there is, and they get their energy back on the bench. Beside it, the table <b>Knockdowns to empty a
          skater</b> gives the costs for 2 to 10 knockdowns, each row with a button that sets both; press Energy from
          hits only first for hits alone. Any knockdown counts, whoever makes it (a poke check or a goalie included),
          but not a bump the skater stays up from, the puck, or a hit after the whistle. Energy never goes below 0.
        </li>
        <li>
          <b>Puck friction</b>: how quickly a loose puck slows down. On the SNES SA-1 builds, the SA-1 timing fixes
          make the puck slide as in the original game.
        </li>
        <li>
          <b>Looks and sound</b>:
          <ul>
            <li><b>puck colours</b> and <b>net colours</b>: drawn in the crowd's or a team's colours;</li>
            <li><b>the fan in green</b>: their missing arm and leg put back; and <b>no fans in the stands</b>;</li>
            <li>
              <b>Clockwise's sprite edit</b>: taped sticks, eyes and redrawn nets, with more of the same by NOSE4Web;
            </li>
            <li>
              the title screen without its <b>"NHL Hockey 94" lettering</b>, <b>NHL shield</b> or <b>NHLPA logo</b>, so a
              title picture can carry the league's own (NHL 94 Genesis);
            </li>
            <li>
              <b>Ron Barr's pick every game</b>: Ron Barr names the team that came out hotter before every game, not only
              when the gap is wide; or <b>by a coin flip</b>: a team named at random, whatever its form;
            </li>
            <li>the <b>intro screen wait</b>.</li>
          </ul>
        </li>
      </ul>
      <p>
        <b>Legacy hacks</b>, the last group before Apply, are kept for league ROMs that already have them; a better fix
        has replaced each one.
      </p>
      <ul>
        <li>
          <b>smozoma's weight bug fix (legacy):</b> smozoma's fix, from smozROM. The NHL94 Match Viewer project has
          since found that it gets the cause wrong: in the original game the heavier checker is meant to do better,
          and the bug only affects checks by a player a person controls. smozoma's fix swaps the weights round, so
          the computer's checkers then do better the lighter they are, and it counts both players' checking ratings.
          For the weight bug, use the weight bug and C-then-B fix instead. If a league keeps this one, keep checking
          ratings near the original game's: most forwards 2 or 3 out of 6, most defencemen 2 to 4, very few players
          5 or 6.
        </li>
      </ul>
      <p>
        For the choices smozROM offers, the editor makes exactly the same ROM smozROM would. smozROM always puts in
        the second-assist fix and the plus-minus statistic, and adds bodycheck statistics with the weight bug fix;
        here each can be chosen by itself. Whatever you choose, play a game on the hacked ROM before a league does.
      </p>

      <h3 id="help-rink">Rink colours</h3>
      <p>
        <b>Rink colours</b>, in the list on the left under Game, has 16 colours for the ice and 16 for the arena around it (the SNES has more;
        see <i>The SNES game</i>). They are
        shared by every rink in the game (on NHL 94 each home team can have its own boards trim and red markings, and on
        NHL '95 and the SNES its own crowd colours; see below). Use the list above the picture to preview different parts of the rink and
        the pause menu.
      </p>
      <ul>
        <li>
          <b>The whole rink</b> (Genesis) draws the rink as the game has it, from the ROM's own
          pictures: the ice and its markings, the boards, the benches, the penalty boxes and the crowd, in the page's
          colours, with the players on the benches in the colours of the two teams chosen. <b>Export as PNG</b> saves
          it, to look at or to draw on in a paint program. The block at centre ice is where the game puts the home
          team's centre ice logo as a game starts.
        </li>
        <li>
          <b>Each home team's rink colours</b> (NHL 94) gives each home team its own boards trim (the band along the
          foot of the boards, and the bench and penalty box edges) and red markings (goal lines, faceoff circles and
          dots, centre line): the two rink colours nothing else on the screen uses. <b>From each team's banner
          colours</b> sets every team at once from its banner's two colours, the darker for the markings. On NHL '95
          and the SNES, whose rink colours are shared with the score box, <b>Each home team's crowd colours</b>{' '}
          dresses the home crowd in two colours a team instead (from the banner, or chosen). Tested in the game by the
          NHL94 Match Viewer project.
        </li>
        <li>
          <b>Import a PNG</b> (NHL 94 and NHL '95) puts an edited picture back. Each square of 8 by 8 pixels keeps the
          colours it has: the rink's, or the teams' for the players on the benches. A bench square you change only in
          colours every team shares keeps the teams' colours. Changed in any other colour, it takes the rink's, and its
          seated players then look the same for every team. A rink square may take the rink's other colour row if its pixels fit it
          better (the crowd's skin colours are only in that row). The centre ice logo's block, the replay icon and the
          three stars box (in the rows below the rink) and the boards and glass drawn in front of the players stay as
          they are. The rink has room for only so many different squares; a square that repeats another, turned round
          or not, costs nothing. A picture over the limit can still go in with <b>Make it fit</b>, which shows first
          which squares it would swap for the closest ones (the least different anywhere on the rink). Click one to
          keep it exact, or choose the squares that may be merged yourself (the dimmed squares take none of the
          rink's room, so choosing them frees nothing), then <b>Put it in</b>. The reverse angle replay has its own
          rink, chosen under <b>Rink</b>: put a picture in for it too, or the replays show the old one.{' '}
          <b>Put back the original rink</b> undoes both. Tested in the game by the NHL94 Match Viewer project.
        </li>
        <li>
          <b>Edit the rink…</b> (NHL 94 and NHL '95) draws on it here, a stroke at a time, with the same rules, the
          squares counted as you draw, and <b>Copy</b> and <b>Stamp</b> to repeat a part (snapped to the squares).
          Where the rink is full, a stroke merges up to 16 nearly matching squares elsewhere to make room, outlined in
          yellow (Undo takes them back); a stroke that needs more is refused. Tested in the game by the NHL94 Match
          Viewer project.
        </li>
        <li>
          The benches (NHL 94):
          <ul>
            <li>
              <b>The bench players' shadows</b> picks the colour of the dark shadows at the bench players' legs, one
              that every team shares, so both benches match. Tested in the game by the NHL94 Match Viewer project.
            </li>
            <li>
              <b>The benches' floor</b> is see-through in the original game, showing the ice's colour. It can be one
              of the rink's own colours instead (a light grey, say), which the game draws over the floor of both
              benches, in play and in replays, the players in front; it follows the benches as they are when the ROM
              is saved. An imported picture whose bench floor is painted in one of the rink's colours sets it to that
              colour, the benches' squares staying as they are. Tick <b>and the penalty boxes' floor</b> to have the
              penalty boxes' see-through floor drawn in the same colour. Tested in the game by the NHL94 Match Viewer
              project.
            </li>
            <li>
              <b>Copy the benches from another ROM</b> puts both benches, on both rinks, back as another NHL 94 ROM
              has them (the original game's, or your league's from before), where painting or a picture has lost
              them, and with <b>and the penalty boxes</b> ticked the penalty boxes too. Tested in the game by the NHL94
              Match Viewer project.
            </li>
            <li>
              <b>Keep this ROM's benches and penalty boxes</b> (ticked to begin with) leaves them as the ROM has them
              when a picture is imported, so a picture drawn on another ROM's export (the original game's, say) cannot
              bring that ROM's in. Benches or boxes drawn anew in the picture (grey penalty boxes over clear ones, say)
              still go in. A picture made in other team colours is read as it was made: bench squares it shows
              unchanged stay exactly as they are. Tested in the game by the NHL94 Match Viewer project.
            </li>
          </ul>
        </li>
        <li>
          <b>Rink theme</b> (NHL 94) redraws the stands of both rinks, and the crowd behind the side-on scoreboard, in
          one go: <b>Outdoor</b> (snow and pine trees) or <b>Empty arena</b> (empty seats). The ice, boards, benches
          and penalty boxes stay. Tested in the game by the NHL94 Match Viewer project.
        </li>
        <li>
          The fans who move (NHL 94 and NHL '95) are small pictures the game draws over the stands. Those over stands
          changed here (a picture, a stroke or a theme) are hidden as they change. <b>Show the fans</b> boxes each one
          on the rink (and on the side-on scoreboard): click one to hide or show it, or drag a box over an area to hide
          every fan it touches (Shift shows them). <b>Hide every fan</b> hides them all at once, and <b>No fans in the
          stands</b> (Hacks page) still hides them all. Tested in the game by the NHL94 Match Viewer project.
        </li>
        <li>
          <b>Side-on scoreboard</b> (NHL 94) is the rink seen from the side behind the pause menu and the
          intermission, with its own <b>Export as PNG</b>, <b>Import a PNG…</b> and <b>Edit the side-on
          scoreboard…</b> (to draw on it here), for a logo or ads on its boards and glass, in the rink's colours.
          Tested in the game by the NHL94 Match Viewer project.
        </li>
        <li>
          On the SNES the page's own picture of the rink, with the home team's centre ice logo in place, has an{' '}
          <b>Export as PNG</b> button too, and <b>Import a PNG…</b> and <b>Edit the rink…</b> to put an edited one
          back, with room for about 85 more squares. The centre ice logo's place and the replay icon stay as they
          are, and a moving crowd square drawn over stops moving. The rows below the rink (the pause scoreboard's side
          view) can take ads too, drawn here with <b>Edit the pause side view…</b>. Tested in the game by the NHL94
          Match Viewer project.
        </li>
      </ul>

      <h3 id="help-league">League</h3>
      <p>
        The <b>League</b> page looks across every team.
      </p>
      <ul>
        <li>
          <b>Find a player</b> searches all rosters as you type. Part of a name is enough, and several words can be
          in any order. Click a team in the results to go to it, or choose a team under <b>Move to</b> to move a
          player there, as on the team pages: they go after its last goalie, forward or defenceman, and both teams' lines
          are kept in step. A team keeps 1 to 4 goalies. A forward can only play defence on a team that has 15 forwards,
          so the editor asks first.
        </li>
        <li>
          <b>How the teams compare</b> is a table of overall ratings, as the game shows them, averaged for each
          team. <b>First line</b> is the five skaters on the NLC line, the one that plays when line changes are
          off, and <b>Its goalie</b> is that line's goalie; for a league that plays without line changes these two
          numbers are the team. The rest cover the whole roster. Click a heading to sort by it. Numbers well above
          or below the league average are coloured, to pick out stacked and thin teams. <b>Overall</b> is the team's
          overall from its page: every skater on the Sc1, Sc2 and Chk lines once, and the NLC goalie. For a league that plays
          with line changes, <b>Show every line</b> adds a column for each of the other lines (the scoring and
          checking lines, and the power play and penalty kill units), each the average of its five skaters; point
          at a number to see its forwards and its defence pair apart.
        </li>
        <li>
          <b>Strength</b> (NHL 94 Genesis): how strong a team should play, from the NHL94 Match Viewer project's study of
          the Classic leagues' results. It is 71% the average league value of the team's four best forwards, 15% its
          three best defencemen and 14% its best goalie, so on the same 0–99 scale as the league value (see{' '}
          <b>LV</b> under <i>Players and goalies</i>). Built only on the best players, it does not depend on how the lines are
          set. It shows how strong a team really is far better than the game's Overall, so it is the better measure
          of whether a league is balanced. <b>League balance</b> can be measured by it too. It is not for ROMs
          with 0 to 15 ratings, nor for NHL '95, which has no league value. SNES team results vary too much from season to
          season to build one.
        </li>
        <li>
          <b>Two teams side by side</b> puts any two teams' ratings next to each other: the overall, every line,
          the starting goalie, the forwards, the defence and the best goalie, with the higher of each marked and the
          difference between them. Use it to preview a playoff series, or to see what a trade did to two teams.
        </li>
        <li>
          <b>League balance</b> ranks the teams by one rating (the overall, the first line for a league without line
          changes, or all the skaters), with each team's distance from the league average drawn as a bar. Above it
          are the average, how far the best team is above the weakest, and the standard deviation (how spread out the teams are): the smaller these
          are, the more even the league. Teams more than one standard deviation from the average are marked. The
          original game's All-Star teams are left out unless you turn on <b>Count the All-Star teams</b>.
        </li>
        <li>
          <b>Schedule maker</b> makes a regular season for the teams ticked (at first, the teams the menu offers, without
          the All-Stars): each pair meets as many times as you say, more often within a group if teams are given groups;
          home and away are shared out as evenly as they can be, and the games are laid out in game days in which no
          team plays twice. <b>Mix again</b> gives another order of the same games, and <b>Save as a spreadsheet</b> a
          CSV of them. The ROM is not changed.
        </li>
      </ul>

      <h3 id="help-trade">Trade and free agents</h3>
      <p>
        The <b>Trade</b> page exchanges players between two sides. Choose a team for each, select the players each
        gives up, and the page shows what the trade would do before you make it: each team's size, the rating of
        its first line and of its skaters, and its best goalie, before and after. Either side can give nothing,
        which makes it a plain move. Each player is listed with all their attributes, as on their team's page, so you
        can weigh one against another; turn off <b>Show attributes</b> for a shorter list. On a narrow window the two
        sides sit one above the other.
      </p>
      <ul>
        <li>
          Skaters keep their role: a forward arrives among the other team's forwards, a defenceman at the end. A team
          can have 15 forwards at most: any more play defence, and the page says who before you make the trade.
        </li>
        <li>
          A goalie traded for a goalie takes the other's spot on the roster, so the lines stay as they were. A goalie
          can also go for a skater, or on their own: one who arrives goes after the team's goalies, and where one who
          leaves was on the lines, the team's first goalie takes their place. A team keeps 1 to 4 goalies.
        </li>
        <li>
          A team has to keep at least 5 players and can hold 26. Two full rosters can still trade one for one.
        </li>
        <li>
          Where a player who leaves was on their team's lines, the best spare player of the same kind takes their place:
          one on no other line that takes turns with it, then the highest overall. That can be the player who arrives.
          The page names who takes which place, so you can look the lines over.
        </li>
        <li>One Undo takes back one trade.</li>
      </ul>
      <p>
        For a quick release or signing there is no need to leave a team's page: select players and press{' '}
        <b>Release selected</b>, or choose a free agent and press <b>Sign</b> (shown while there are free agents). To sign a goalie, select the goalie they
        are to replace first.
      </p>
      <p>
        <b>Free agents</b> are players you are holding on no team. Choose Free agents as one side to release a
        player to them or to sign one from them; a goalie can be swapped with a free-agent goalie. They are part of
        your work, kept in this browser and in a project file, but they are <b>not in the ROM</b>: a downloaded ROM
        has only the players on teams, and Check ROM reminds you when some are waiting.
      </p>
      <p>
        They do have a sheet in the spreadsheet files, <b>freeagents</b>, with the same columns as the players
        sheet less the team. That sheet is the whole list: importing it replaces the free agents you had, so add
        rows to bring players in and delete rows to drop them. It is a way to prepare a draft pool in Excel and
        then sign players from it on the Trade page.
      </p>

      <h3 id="help-bulk">Bulk changes</h3>
      <p>
        <b>Bulk changes</b>, on its <b>Attributes</b> tab, alters one attribute for many players at once: raise or lower it by a number of steps,
        set it, cap it, or give it a floor. Choose skaters, forwards, defencemen or goalies, on every team or one,
        and optionally only players within a range of overall rating.
      </p>
      <p>
        The page lists everyone who would change, with the attribute and overall rating before and after, and
        nothing happens until you press <b>Apply</b>. Players already at the end of a range are left out, since
        they would not change. One Undo takes the whole change back.
      </p>
      <p>
        For weight there is one more choice, <b>Convert from another era's weights</b>. ROMs can be set up so that
        the lightest weight stands for anything from 102 to 152 pounds, to suit the year they represent. If
        players' weights were set for a different base from this ROM's, as when a roster comes in by spreadsheet
        from an older season, choose the base they were set for and each player is moved to the weight here
        nearest the pounds they had. Weights go in steps of 8 pounds, so the nearest can be up to 4 pounds out.
        Import a team does this by itself when the two ROMs differ.
      </p>
      <p>
        Ratings have seven steps, which the game shows as ranges such as 81-98, so "raise by 1" moves a player up
        one range. On a ROM with 0 to 15 ratings, one step is one value. NHL '95 keeps stick handling in sixteen
        steps, and there one step is one of the sixteen. Hand, fighting and the goalie values the game does not use
        are not offered.
      </p>

      <p>The page's other tabs change many teams at once:</p>
      <ul>
        <li>
          <b>Overall shown</b> sets each team's shown overall to its roster's average.
        </li>
        <li>
          <b>Generic player pictures</b> (NHL 94 on the Genesis) gives every featured player on the teams you tick
          the generic goalie or skater picture, in place of their own photos.
        </li>
        <li>
          <b>Home and away</b> shows how the teams' Home and Away ratings differ (the home team adds its Home rating,
          and the away team takes its Away rating off, five of each player's ratings as they come on the ice), and
          sets one pair for every team: the same advantage in every game, or 0 and 0 for none. Undo takes it back.
        </li>
        <li>
          <b>Lines for every team</b> builds every team's lines from the players' ratings, as a team page's Build all
          lines does (see Lines), or only each team's broken lines, and lists the teams that have any. Undo takes it
          back.
        </li>
        <li>
          <b>Move teams</b>: changes the order of the teams, in the Game Setup menu, the team list and the
          spreadsheet files. Use the arrows beside a team, or choose its new number from the list there, or use{' '}
          <b>Put the first 26 teams in alphabetical order</b> (with your ROM's number) to sort the league's own teams (those the menu offers, up
          to the last playoff team) by name, leaving the All-Star teams and any others after them. Everything about a
          team moves with it: players, lines, names and colours, logos, banners, player photos, organ songs and score
          logos, and the rest. The playoff draws, the main menu's starting teams, the start of the season and the
          league rules' exempt teams follow their teams too, and a project file saved afterwards remembers the move.
          The Reset buttons and Changes still compare each team with itself as opened, and Changes lists the moves;
          Compare ROMs matches teams by name when two ROMs list them in different orders, as last season's and this
          season's may.
          <ul>
            <li>
              Spreadsheet, picture and project files made before the move name teams by their old numbers: import
              them with <b>Match teams by name</b> turned on (see below).
            </li>
            <li>
              A playoff team moved past the league's last one is no longer a playoff team: new playoffs started
              with it start as the last one instead. Check ROM says if the draws need changing.
            </li>
            <li>
              An emulator's battery save remembers things by team position (saved lines, and on the Genesis crowd
              records), so start a new save file after downloading.
            </li>
            <li>
              Not offered for NHL '95, nor for NHL 94: EVO, which builds its own menus and playoffs, nor for ROMs whose logos,
              banners, photos or songs the editor cannot follow; the page says why. On the original SNES game, if
              replaced logos have already used up their room, the move may not fit, and the page says so.
            </li>
          </ul>
        </li>
      </ul>

      <h3 id="help-importteam">Import a team</h3>
      <p>
        <b>Import a team</b> brings one team in from another ROM to replace a team in the editor. Use it when an
        owner sends back their own edited ROM, or to carry a team over from an earlier season. Choose the other
        ROM, the team to take, the team to replace, and which parts to bring: names, roster and lines, colours,
        logos and banners, and player photos (with the roster). The team's organ songs come with its names.
      </p>
      <p>
        <b>Every team at once</b>, lower on the same page, brings logos and colours in for every team both ROMs have,
        matched by name: the same place and nickname, or else a nickname only one team in each ROM has. Untick any
        team to leave it out. It is a quick way to give a real season's teams (Real NHL season) the logos of a league
        ROM that has them. Names, rosters and photos stay as they are, and Undo takes it all back. It works between
        ROMs for the same console only; between the Genesis and the SNES, Picture files can carry logos across as PNG
        pictures. Where the logos or banners run out of shared room, the teams after that keep theirs, and the page
        lists which.
      </p>
      <ul>
        <li>The roster and lines come together, because lines name players by their place on the roster.</li>
        <li>
          The team's six ratings come with the roster. If only one of the two ROMs has the power play and penalty
          kill fix, those two ratings are swapped so that the team plays as it did; the notes say so.
        </li>
        <li>
          The two ROMs can be different kinds, such as the original game and the 30-team ROM. The teams do not have
          to be in the same place in both.
        </li>
        <li>
          Each picture is brought in separately, and the page says which made it. One that needs more room than
          the ROM has is left alone; give the logos and banners more room on any team's page and import again.
          Banners that every team shares in this ROM are also left alone.
        </li>
        <li>On the Genesis the centre ice logo is drawn with the home colours, so bring the colours with it.</li>
        <li>
          On the SNES, <b>Logos</b> brings the team logo, the centre ice logo and the score logo. The centre ice logo
          is fitted to the colours this ROM uses for it (or brings its own colours, in builds where each team has
          its own centre ice colours); teams that share it here get it too. If the other ROM shows the team's
          letters in the score box, so will this one, and a ROM without score logos leaves this one's alone.
        </li>
        <li>A bigger roster needs more room; the bytes free at the top of the page show whether it fits.</li>
      </ul>

      <h3 id="help-realseason">Real NHL season</h3>
      <p>
        Fills teams with the players of a real NHL season, any from 1967-68 on, with ratings worked out from that
        season's stats. For NHL 94, the SNES game and NHL '95; not for NHL 94: EVO, whose attributes mean other things.
      </p>
      <ul>
        <li>
          <b>The players:</b> each team gets the goalies, forwards and defencemen with the most games for it (2, 15 and 8
          to begin with, as the original game has). A player traded during the season goes to the team they played the
          most games for, or, if you choose, the team they ended the season with. Names are written as the game can show them: no accents, a hyphen as a space, and a first
          initial for a name longer than 19 letters. Teammates who wore the same number at different times that season
          each get one: the one with more games keeps it, and the other takes the next free number.
        </li>
        <li>
          <b>The ratings:</b> each stat is turned into where the player stands among that season's players of the
          same kind, so any era is rated alike. The ratings are then given out in the same proportions as the original NHL
          94's, except that every player who scores as high as a top rating needed in 1992-93 gets it, however many do,
          and the season's leader in the stat a rating rests on most (assists for passing, for example) always gets it.
          EA rated no defenceman above 4 in Offensive Awareness, so a defenceman whose season would earn a forward more
          gets the forward's rating: Paul Coffey a 5 in 1985-86, and Bobby Orr, with more assists than any forward in
          1970-71, a 6. A player's size does not lower their Agility (Weight already does that in the game), age counts a little
          against Agility and Speed, and age does not count for skills such as passing. The weights were set so that 1992-93, the season EA rated the original game from, gives back EA's
          ratings within one step for about nine players in ten, and nearly all of them for Offensive Awareness, Shot
          Accuracy, Roughness and Aggression. Speed, Agility and Checking are the least sure, as no stat measures them.
          Weight, shooting hand and glove hand are the player's own; fighting comes from penalty minutes and size. The
          Walkthroughs page, under <i>How Real NHL season rates players</i>, has the whole method and every weight.
        </li>
        <li>
          <b>Where each team goes:</b> to the ROM's team of the same name or franchise (the Atlanta Flames where the
          Calgary Flames are), and the rest to the teams left over, not the All-Star teams. Change any of them, or
          choose Keep as it is. A season with more teams than the ROM has places needs a ROM with more teams (such as
          a league's 32-team ROM) to bring them all in; the page says when.
        </li>
        <li>
          <b>Fill the All-Star teams:</b> the ROM's All-Star teams take that season's best players by overall rating,
          East and West: the conferences (Wales and Campbell from 1974-75 to 1992-93), or before then the divisions.
          Each takes as many goalies, forwards and defencemen as the other teams get, with new lines, and keeps its
          names and team ratings. Left off, they stay as the ROM has them.
        </li>
        <li>
          <b>What else changes:</b> lines are built afresh, the Offence and Defence ratings follow the team's goals
          for and against, and from 1977-78 (the NHL has no figures before) the power play and penalty kill ratings
          follow that season's percentages, all using the values the ROM's teams already had. With the power play and
          penalty kill fix in the ROM or not, each goes where the game reads it. With <b>Use that season's team names</b>, the
          place, initials and nickname come too; logos, colours and the arena stay. To give the teams the logos and
          colours of a ROM that has them, use <b>Every team at once</b> on the Import a team page.
        </li>
        <li>
          <b>Re-rate the players this ROM has:</b> keeps the ROM's teams and rosters, and gives each player found by
          name in the season the ratings that season gives them (weight and hands too). A name the season has twice is
          matched by number as well, and a first initial and last name, or a last name with letters left out (as EA
          wrote Feathrston), where only one player fits; the page lists each match made that way, to check. Everyone
          who played counts: a player with too few games for a roster is rated against those who made one, without
          changing anyone else's ratings. Players not in the season keep theirs. With the original NHL 94 and 1992-93,
          682 of its 684 players are found.
        </li>
        <li>
          <b>That season's rules:</b> sets the Hacks page's rules for tied regular-season games to that season's. To
          2003-04 a game still tied after overtime ends in a tie; from 2005-06 it goes to a three-round shootout after
          one overtime. That overtime is 4 on 4 from 1999-2000 and 3 on 3 from 2015-16. The games always play an
          overtime, so before 1983-84 there is still one. The playoffs play overtime until a goal, 5 on 5, as they always
          have. The overtime's length stays as Game settings has it.
        </li>
        <li>
          <b>Offer only these teams in the menu:</b> after bringing them in, moves the season's teams to the top of the
          team list, sets the menu to offer only them and the All-Star teams, and makes new playoff draws of them
          alone, as Move teams, Teams in the menu and Fill the draws with the league's teams would by hand. The other
          teams stay in the ROM after them. Where the menu offers fewer teams than the ROM has, the page also says
          before you bring them in if a team would go where the menu cannot pick it.
        </li>
        <li>
          If the rosters need more room than the ROM has, it is given more roster space first; if that is not enough,
          the skaters with the fewest games are left out, and the page says how many.
        </li>
        <li>Undo takes it all back. The stats come from the NHL's public stats service.</li>
      </ul>
      <p>
        <b>What it does not do.</b> These stay as the ROM had them, for you to change if you want them to match the
        season:
      </p>
      <ul>
        <li>
          <b>Logos and team colours:</b> NOSE4Web has no old logos to offer. Bring your own pictures, or a ROM that has
          them (<b>Every team at once</b> on Import a team, for a ROM of the same console).
        </li>
        <li>
          <b>Banners:</b> with <b>Use that season's team names</b>, NHL 94 for the Genesis gets banners with the new
          city for a team in another city's place, and so does the SNES game where the ROM has room for the name. On
          NHL '95, change them on the team's page.
        </li>
        <li>
          <b>Player photos:</b> they stay in their places on the roster, so many end up on the wrong players. Import new
          ones on each team's page. On NHL 94 for the Genesis, <b>Generic player pictures</b> on Bulk changes can clear
          the old ones all at once. (NHL '95 has no photos to change here.)
        </li>
        <li>
          <b>Stadium names:</b> type the old arena in the <b>Stadium</b> box on each team's page.
        </li>
        <li>
          <b>The lines the teams really played:</b> the new lines are built from the ratings.
        </li>
        <li>
          <b>The ROM's other teams:</b> when the season had fewer teams than the ROM has, the teams left over are not
          deleted, and they keep the players they had. <b>Offer only these teams in the menu</b> hides them from the
          menu and from new playoff draws.
        </li>
        <li>
          <b>Other rules, music and screens:</b> only the rules for tied games follow the season. Penalties and other
          rules are on <b>Hacks</b>, the songs are on <b>Music</b>, and the title screen stays the game's own.
        </li>
      </ul>

      <h3 id="help-newseason">New season</h3>
      <p>
        <b>New season</b> (under League administration) marks where a league season begins. Use it once a season, when
        the off-season starts: before the trades, signings, rookies and rating changes of the season ahead.
      </p>
      <ul>
        <li>
          <b>What it does:</b> it keeps the teams, settings and hacks as they stand now as the season's starting point,
          and gives the work the new season's name (Season_12 becomes Season_13; you can type another). It can first
          save a project file of the season just ended, and can let the free agents go.
        </li>
        <li>
          <b>Why use it:</b> from then on the <b>Changes</b> page, with <b>since the season began</b>, lists everything
          changed in the off-season, however many times you close the editor or download the ROM in between. That list
          is the report to post for the league: every trade, signing, release, new player and rating change.
        </li>
        <li>
          <b>Without it:</b> Changes can only list what changed since this ROM was opened, or since the last season you
          started, so a report can miss changes from an earlier sitting or mix two seasons.
        </li>
        <li>
          It changes nothing in the ROM, and the starting point is not kept in it: it is kept in this browser and in a
          project file. To keep it on another computer, save a project file. Your league rules carry over. Starting
          another season replaces the starting point, and Undo takes it back.
        </li>
      </ul>

      <h3 id="help-boxscores">Box scores</h3>
      <p>
        <b>Box scores</b> (under League administration) turns a game's box-score QR code back into its box score, to save
        for the league's site. The code shows after a game on a ROM that has the <b>Box-score QR code</b> option, on the
        Hacks page.
      </p>
      <ul>
        <li>
          <b>To see the code in the game:</b> press C on Player Stats (X on the SNES), or choose QR Code in the
          end-of-game menu (on the STATS tab in NHL '95).
        </li>
        <li>
          <b>To read it:</b> choose <b>Read a screenshot</b>, or paste the screenshot or the code's text. Where the
          browser can, <b>Scan with the camera</b> reads it off a screen.
        </li>
        <li>
          Open the ROM the game was played on first, to see the teams' and players' names. The box score saves as a
          spreadsheet or as JSON.
        </li>
      </ul>

      <h3 id="help-byname">Matching teams by name</h3>
      <p>
        Spreadsheet files, picture files and project files all say which team each thing belongs to by the team's
        place in the list. That is right when the files go back into the ROM they came from, or into one with the
        teams in the same order. Where a ROM lists the same teams in another order, turn on{' '}
        <b>Match teams by name</b> on the page you are importing from, and each thing goes to the team of the same
        name wherever it is.
      </p>
      <ul>
        <li>
          <b>Spreadsheet files:</b> rows of the teams, players, lines and songs tables are matched, by the Team name
          column, or by Location and Name in the teams table. The team number in a row is then ignored, and the
          Team column can even be left out. Because the name is what finds the team, this is not the way to rename
          one. If any row names a team the ROM does not have, nothing is imported and every such row is listed.
          Playoff draws already name their teams.
        </li>
        <li>
          <b>Picture files:</b> each file goes by the team name in the middle of its name. One whose team is not
          in the ROM is left out and listed, and the rest go in.
        </li>
        <li>
          <b>Project files:</b> every team has to find a team of its name, or nothing is opened. Playoff draws and
          league rules follow the teams.
        </li>
      </ul>
      <p>
        Names have to agree exactly, apart from capitals in spreadsheets. Where two teams share a name, as leagues
        of different years can, the number is used to tell them apart.
      </p>

      <h3 id="help-csv">Spreadsheet files</h3>
      <p>
        <b>Spreadsheet files</b> exports everything in the editor as {CSV_TABLES.length} tables that Excel and
        similar programs can open, and imports them again. Every table covers every team. There are two forms, holding
        the same tables:
      </p>
      <ul>
        <li>
          <b>An Excel workbook</b>: one .xlsx file named after the <b>File name</b> at the top of the page, with a sheet for
          each table. <b>Export My_League.xlsx</b> (the button shows your own file name) saves it, and <b>Import a
          workbook…</b> reads it back. Keep the sheet names as they are. Sheets with other names, such as your own
          notes, are ignored.
        </li>
        <li>
          <b>CSV files</b>: one file for each table, each starting with the File name, for example{' '}
          <i>My_League_Season_10_players.csv</i>.
        </li>
      </ul>
      <table className="left">
        <tbody>
          {CSV_TABLES.map((table) => (
            <tr key={table.id}>
              <td>{table.id}</td>
              <td className="wrap">{table.description}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>To use the CSV files:</p>
      <ol>
        <li>
          Click <b>Export all {CSV_TABLES.length} files</b>, or <b>Export CSV</b> beside one table. Your browser may ask
          once for permission to download several files.
        </li>
        <li>Edit the files and save them, keeping the CSV file type and the ending of each file's name.</li>
        <li>
          Click <b>Import files…</b> and choose one file or several together. They are applied in the right order
          whatever order you pick them in.
        </li>
      </ol>
      <ul>
        <li>
          Turn on <b>List teams in alphabetical order</b> before exporting to have the teams, players, lines and songs
          tables list the teams by name. Each row keeps its team number, so such a file imports just the same. To put the
          teams in that order in the ROM itself, use <b>Move teams</b> on the Bulk changes page.
        </li>
        <li>
          An import is all or nothing. If any row in any chosen file is wrong, nothing changes, and each problem is
          listed with its file and spreadsheet row number.
        </li>
        <li>
          In the players file, a team's whole roster is replaced by the rows listed for it. You can keep the rows in
          any order: the <b>Position</b> column (G, F or D) and the <b>Order</b> column decide the roster order, and
          the goalie, forward and defence counts are set from what you list. Attributes are the stored values, 0 to
          15.
        </li>
        <li>In the teams file, only the columns present are changed, and an empty cell keeps the current value.</li>
        <li>
          In the songs file, each team has a row and each of its six organ songs a column, holding the song's number,
          or 0 for Random. The songlist file says which song each number is: on the Genesis these are the forum
          list's numbers, 1 to 72 (in NHL '95 its own songs, 1 to 36); on the SNES they number the songs the ROM's song tables hold, so export the two
          files together, and again after putting a song in from a MIDI file. An empty cell keeps the song the team
          has. A league ROM whose song table has no room for its last teams gets the table moved to free space when
          one of them is given songs, as on the team page. Importing the songlist file changes nothing.
        </li>
        <li>
          Colours are written like <i>#24ffff</i> and are matched to the nearest colour the console can show.
        </li>
        <li>Importing a workbook follows the same rules, and problems are listed by sheet and row.</li>
        <li>
          Lines, playoff draws and menu choices are written by name. Where two share a name, a number is used
          instead, written like <i>#12</i> for a roster position.
        </li>
        <li>Columns the editor does not know, such as your own notes, are ignored. So are Overall and League value, and Team name unless <b>Match teams by name</b> is on.</li>
        <li>Importing a set changes the File name box to that set's name.</li>
        <li>
          <b>League website players file</b>, at the bottom of the page, saves every player in the format the league
          website asks for when a new league is set up. It is for the website only: it does not import back.
        </li>
      </ul>
      <p>
        To build a ROM for a new season: open the base ROM, add roster space if the button is offered, import that
        season's files in one go, check the free space, and download.
      </p>

      <h3 id="help-picturefiles">Picture files</h3>
      <p>
        <b>Picture files</b> handles every team's logos, banners and player photos at once, as the spreadsheet
        files do the rest.
        <b> Export all pictures</b> saves them as PNG files in one zip, named with the File name box at the top.
        <b> Import pictures</b> takes a zip, or any number of PNG files, and replaces the pictures they are for. The
        zip also has a <code>screens</code> folder, for the whole screens a league makes its own. On NHL 94 for the
        Genesis these are the title screen, the main menu background, the Stanley Cup screen&apos;s background and cup,
        the rinks and the side-on scoreboard; NHL &apos;95 has the title screen and the rinks, and the SNES the main menu
        background and the rink. Each goes in as on its own page (Game settings or Rink colours), with the same rules,
        and one that matches the ROM is skipped.
      </p>
      <ul>
        <li>
          Each file's name says what it is: <code>03_Buffalo_Sabres_menu_logo.png</code>. The number is the team's
          place in the list and the ending is the picture: <code>rink_logo</code>, <code>menu_logo</code>,{' '}
          <code>menu_banner</code>, <code>visitor_banner</code>, <code>game_banner</code> or, on NHL '95,{' '}
          <code>pause_banner</code>. The team name in the
          middle is only there for you (unless you turn on <b>Match teams by name</b>, below), so renaming a team does
          not send its pictures astray.
        </li>
        <li>
          A file that shows what the editor already has is skipped. So you can export, edit a few pictures, and
          import the whole zip again: only the ones you changed are replaced, and the page lists them.
        </li>
        <li>
          To carry artwork to another ROM, such as next season's, export from one and import into the other. Teams
          are matched by their place in the list.
        </li>
        <li>A picture several teams share is in the zip once, under the first of those teams.</li>
        <li>
          Player photos are in the zip too, in a <code>photos</code> folder with a folder for each team, such as{' '}
          <code>photos/02_Boston_Bruins/Cam_Neely.png</code>: one file for each player with a photo of their own.
          Each goes back to the player of its name on that team, wherever they now are on the roster, so a set of
          photos carries to next season's ROM. A photo may be any size, as when imported on the team page. On the
          Genesis a player who is not among the featured players is added to them. On the SNES, Picture files
          holds the team logos, the centre ice logos (named <code>centre_ice</code>) and, where the ROM has them, the
          score logos (<code>score_logo</code>), as <code>02_Boston_Bruins_logo.png</code> and the like, alongside
          the photos.
        </li>
        <li>
          Turn on <b>Match teams by name</b> when the pictures come from a ROM that lists the same teams in another
          order. Each file then goes to the team named in it, wherever that team is in this ROM, and a file whose
          team is not here is left out. Turned off, files go by their number.
        </li>
        <li>
          Pictures are fitted to the colours they are allowed, as when imported one at a time. On the Genesis a centre
          ice logo uses the team's home colours, so import the team colours first if they are changing too.
        </li>
        <li>
          If the ROM has no room for some of them, the rest still go in and the page says which did not. Give the
          logos and banners more room on any team's page, then import again.
        </li>
      </ul>

      <h3 id="help-project">Project file</h3>
      <p>
        A <b>project file</b> holds all your work without the ROM: every team, the colours, the game settings, the
        pictures you replaced (the splash, main menu and Stanley Cup screens included), the organ songs you made from
        MIDI files, your free agents, and where you moved teams. Work the editor keeps only in the ROM itself (player
        photos, score logos, and on the SNES banner and photo colours) goes in as a patch of the
        finished ROM, made only for the copy of the ROM you opened. <b>Save project file</b> on the Project file page downloads it,
        named with the File name box at the top.
      </p>
      <p>Use one to:</p>
      <ul>
        <li>move your work to another computer or browser, where you open the ROM and then the project;</li>
        <li>keep a copy of a season as it stood, to come back to;</li>
        <li>pass your changes to someone who has the ROM themselves, without sending the ROM.</li>
      </ul>
      <p>
        <b>Open a project file</b> lays the project over the ROM as you opened it, replacing whatever you have done
        in the editor since; Undo brings that back. Any roster or picture room you had made is made again first. The
        ROM has to be the same kind the project was made with, with the same number of teams, but it need not be the
        very same file. Opened over the same copy, everything comes back exactly as it was. Opened over a different
        copy, the project's teams, colours and settings replace that copy's, and the pictures you had replaced are
        replaced there too, while pictures you had left alone stay as that copy has them; the work kept only in the
        ROM itself stays as that copy has it, and the page says so.
      </p>
      <p>
        Turn on <b>Match teams by name</b> to put each team in the project where this ROM has a team of the same name,
        for a ROM that lists the same teams in another order. Playoff draws, league rules and anything else that
        points at a team go with it. Every team in the project has to find a team of its name, or nothing is
        opened and the page says which did not.
      </p>
      <p>
        If something in the file does not fit the ROM, the rest still opens and the page says what was left out. A
        project file is not a ROM and cannot be played; download the ROM or a patch for that.
      </p>

      <h3 id="help-check">Check ROM</h3>
      <p>
        <b>Check ROM</b> looks over everything in the editor and lists what it finds in two groups. It updates as you
        work, and a number beside its name in the list on the left counts the first group.
      </p>
      <ul>
        <li>
          <b>Likely to cause trouble in the game</b>: a line position with no player, a goalie in a skater's position,
          a player with no name, a jersey number that is not 00 to 99, a player twice on one line (the game plays that
          line a skater short), a playoff draw naming a team that does not
          exist, a team twice in one playoff draw, a team that no playoff draw has (starting new playoffs with it freezes
          the game), a menu item starting on a choice that does not exist, or team data too large to fit.
        </li>
        <li>
          <b>Unusual, and worth a look</b>: a line without the first goalie in goal, two
          players sharing a jersey number, an attribute outside its normal range, a name with no space, playoff draws
          with teams the menu does not offer, or a main menu starting team the menu does not offer.
        </li>
      </ul>
      <p>
        Click a team's name in the list to go to it. Nothing here stops you downloading, and it is worth a look
        after importing spreadsheet files.
      </p>
      <p>
        Draws made by <b>Fill the draws for round 2</b> hold each team twice on purpose. Check ROM objects to them
        only if <b>Playoffs start in round 2</b> is off on the Hacks page. With it on, Check ROM objects to any other
        draws.
      </p>

      <p>
        Check ROM also notes team colours that would be hard to tell apart in a game. A visiting team wears its away
        colours, so a team's home colours are compared with every other team's away colours, by the colour of the
        jersey and of the pants; and colours close to the colour of the ice all over are noted too. These are notes,
        not problems: the game plays the same, but the players are harder to follow.
      </p>

      <h3 id="help-rules">Your league's rules</h3>
      <p>
        On the <b>Check ROM</b> page, the box marked <b>Your league's rules</b> opens to let you set limits that
        your league keeps to and the game itself does not care about. Fill in the ones you want and leave the rest
        empty. Every team is then checked against
        them as you work, and anything that breaks one is listed under <b>Against your league's rules</b>, with the
        team to click through to. The number beside Check ROM in the list counts these along with the problems.
      </p>
      <ul>
        <li>
          <b>Size and make-up:</b> the fewest and most players, goalies, forwards and defencemen a team may have.
        </li>
        <li>
          <b>Ratings:</b> the highest overall any one player may have; the highest a first line may average, which
          is the limit that matters most where a league plays without line changes; the highest a team's skaters
          may average; and the most a team's overall ratings may add up to, in the manner of a salary cap.
        </li>
        <li>
          <b>No player on more than one team.</b> Players are told apart by name, ignoring capitals and stray
          spaces. A free agent who is also on a team is caught as well.
        </li>
        <li>
          <b>No two players on a team with the same number.</b>
        </li>
        <li>
          <b>No skater on more than one of Sc1, Sc2 and Chk</b>, for a league that plays with line changes on. Those
          three lines take turns, so a skater on two of them plays two shifts in three and rests less, which counts
          for more with the energy options on the Hacks page. The goalie and the extra attacker are left out, and so
          are the power play and penalty kill lines, which come on only for those.
        </li>
        <li>
          <b>Teams the rules do not apply to:</b> select any to leave out, such as All-Star teams or a team used as
          a pool of spare players.
        </li>
      </ul>
      <p>
        The rules never stop you downloading, and they are not written to the ROM. They are kept with your work in
        this browser and in a project file, so a league's rules can be set once and carried from season to season.
        The original game breaks some of them as it comes: its two new teams' players are also on the teams they
        were drafted from, and its stars are on the All-Star teams too.
      </p>

      <h3 id="help-changes">Changes and seasons</h3>
      <p>
        The <b>Changes</b> page lists everything you have changed, in plain words, and keeps itself up to date as
        you work. The number beside it in the list counts the changes. It is worked out from where things stand,
        not from what you clicked, so something changed and changed back is not listed, and a renamed player is one
        change however many lines they are on. <b>Download report</b> and <b>Copy report</b> give you the list as text
        to pass on. Pictures (logos, banners, photos, screens) and music put in from MIDI files are listed since the ROM
        was opened, but not since the season began.
      </p>
      <p>
        The list can run from either of two starting points: <b>since this ROM was opened</b>, or{' '}
        <b>since the season began</b>.
      </p>
      <p>
        The season's starting point is set on the <b>New season</b> page; see <a href="#help-newseason">New
        season</a>.
      </p>
      <p>
        A player released shows as "now a free agent", and one signed as "signed from the free agents", so the
        list reads as a record of the off-season.
      </p>

      <h3 id="help-compare">Compare ROMs</h3>
      <p>
        <b>Compare ROMs</b> describes how what is in the editor differs from another ROM you choose, such as last
        season's. The other ROM is only read. Teams are matched by their place in the list, or by name where the
        two ROMs list them in different orders. Players are matched by name, so
        it reports players added, removed and renamed, changed numbers and attributes, line changes, and changes to
        colours, logos and banners, player photos (by player, so a photo that followed its player is not counted),
        the featured players, score logos and game settings.
      </p>
      <p>
        Above that detail is a summary <b>for the league</b>, which matches players by name across all teams
        instead of team by team. It lists who changed teams, who is new, who is no longer in the ROM, and every
        player whose overall rating changed, biggest change first. <b>Download report</b> saves the summary and the
        detail as a plain text file, and <b>Copy report</b> puts the same text on the clipboard to paste into a
        message or a post. The report is titled with the other ROM's file name and the File name box at the top.
      </p>
      <p>
        Because players are matched by name, a renamed player reads as one leaving and another arriving in the
        summary. Each team's logos and banners are compared too, a line for each one that differs (its pixels, and
        a menu logo's or an SNES team logo's own colours); colours a picture shares with the team are among the
        team's colours. The Changes page lists a logo or banner you have drawn or imported the same way, since the ROM was opened.
      </p>

      <h3 id="help-roms">Supported ROMs and limits</h3>
      <p>
        The editor opens: {SUPPORTED_GAMES.join('; ')}. Genesis files can be .bin or .smd, and are downloaded as
        .bin; SNES files can be .smc or .sfc, and are downloaded as .smc. A ROM edited here, or with the original
        NOSE, can be opened again.
      </p>
      <p>
        League and season ROMs built on the 30-team hack open as that, whatever their size of roster, and so do
        hacks that put fewer skaters on the ice. The editor changes only the data it understands and leaves a
        hack's altered game code exactly as it is, so what a hack does differently keeps working.
      </p>
      <p>
        <a href="https://forum.nhl94.com/index.php?/topic/39316-nhl-94-34-team-by-slapshot67/" target="_blank" rel="noopener noreferrer">
          slapshot67's 34-team ROMs
        </a>{' '}
        of NHL 94 open too, with the Hacks page. Use the 3 MB version (v1.1) if you want
        fighting or the ROM bot: the 2 MB version (v1.0) has no room for either, and little for anything else. In both,
        the computer pulls its goalie late in the game only when exactly one goal behind; the <b>Computer goalie pull
        fix</b> changes that to one or two behind. Tested in the game by the NHL94 Match Viewer project.
      </p>
      <p>
        <b>32-team ROMs for the Genesis</b>, such as Adam Catalyst's 2025 Edition, open with all their teams and the
        Hacks page. The 2025 Edition has room for the recommended fixes, the speed-up and fighting, but not for the ROM
        bot or head bleeding. It keeps a second set of in-game banners for the playoff tree, which has other colours.
        When you change a team's in-game banner, the playoff tree's changes too, in the nearest colours that screen has.
        Tested in the game by the NHL94 Match Viewer project.
      </p>
      <p>
        <b>Match Viewer's own ROM Bot ROMs for the Genesis</b> can be edited and saved, from the version 4.2 that can
        be edited on. The bot stays as it is, and so does the Difficulty line on Game Setup, where players choose its
        level. Fighting can't go into them, as its line would need the same place. The earlier ones open only to be
        looked at: part of their code is in a different place than in the original game, so saving would damage them,
        and the download buttons are off. You can also start from your league's ROM and turn on <b>ROM bot</b> on the
        Hacks page, and <b>ROM bot's level on Game Setup</b> for the same Difficulty line. That way fighting can go in too.
      </p>
      <p>
        <b>User Records with more than 28 teams.</b> The game has room to save records for 28 teams, and the ROMs
        with 30, 32 or 34 teams still save that way. With User Records on, games by the teams after the 28th can overwrite other
        teams' and users' records, or are not saved, and the game does not notice. Keep User Records off with those
        teams, or turn on <b>User Records for every team</b> on the Hacks page. Playoffs are saved correctly.
      </p>
      <p>
        ROMs set up with the hack program smozROM open too, in any of its combinations. The editor can tell how
        such a ROM was set up, as NOSE does, and the top bar says so:
      </p>
      <ul>
        <li>
          <b>A base weight for another era.</b> Weights are shown from the base the ROM uses, so a ROM set up for
          the 2000s shows 144 pounds where the original game shows 140.
        </li>
        <li>
          <b>Ratings from 0 to 15.</b> They are shown and edited as the numbers stored, and every value from 0 to 15
          is on offer. That set-up brings its own way of working out overall ratings, so Ovr and everything built
          on it use a plain average instead: useful for comparing players, but not the number the game shows.
        </li>
      </ul>
      <p>
        Those programs put their own additions in the unused room at the end of a ROM. When the editor needs room
        there, for longer rosters or for pictures, it uses only the room after them and moves nothing, so such hacks
        keep working.
      </p>
      <p>
        Hacked ROMs have been tested less widely here than the original game: the editor can see what a hack
        changed but cannot know everything it relies on. Keep a copy of the file you opened, and try a download in
        the game before you hand it to anyone.
      </p>
      <p>
        Hacks that put fewer skaters on the ice are played with line changes off, and are known to crash with them
        on. That is how those hacks behave, not something the editor causes or can fix. Only the first line, NLC,
        is used in them. Their penalties do not work properly: in a 3 on 3 ROM a first penalty gives no one a power
        play, and a second leaves the team with two skaters (found by the NHL94 Match Viewer project). The Hacks
        page's <b>3 on 3 or 4 on 4 overtime</b> works differently, and its penalties work as the NHL's. Roster edits to these
        ROMs have been checked in the game. A team's page has a notice at the top when the ROM is one of these.
      </p>
      <p>
        Where a ROM is someone's own release, the notice names it and its maker, with a link to its official post on
        the NHL94 forum: NHL 94 EVO by AdamCatalyst, and McMarkis's SNES NHL 94: 32 Team + 60 FPS + Fighting and SNES NHL 94: Fighting + 60 FPS.
        That is where to find the latest version and its notes.
      </p>
      <ul>
        <li>
          <b>NHL 94: EVO</b> rebuilds much of the game, and the editor supports part of it: rosters, lines, team
          names, team and rink colours, and the centre ice and menu logos, along with the spreadsheet and picture
          files for those. Its 64 teams are listed under its three leagues. What differs:
          <ul>
            <li>
              Game settings, playoff draws and banners are kept in ways the editor cannot follow. They are not shown
              and are never changed.
            </li>
            <li>
              Attributes are edited as the values stored, 0 to 15, because that hack gives them meanings and
              display numbers of its own. Three goalie values the original game leaves at zero are in use there;
              the editor shows them as G7, G9 and G10 without knowing what they stand for.
            </li>
            <li>
              The game works out overall ratings its own way. The editor's Ovr, and everything built on it such as
              the League page, uses a plain average of a player's values instead: useful for comparing, but not the
              number the game shows.
            </li>
            <li>
              Each team has a fixed amount of room of its own. The figure at the top of the page shows the room left on the fullest
              team, and a team that outgrows its room has to be trimmed before the ROM can be downloaded.
            </li>
            <li>
              The colour previews are drawn with the original game's player artwork, which that hack has redrawn, so
              they show roughly where each colour goes, not exactly.
            </li>
            <li>
              Check ROM does not look for strips that are hard to tell apart in this ROM, since its players are
              painted with the colours in ways of its own.
            </li>
            <li>
              Bringing a team in from the original game or a 30-team ROM carries its attributes across as stored,
              on the other scale, so they need adjusting afterwards.
            </li>
          </ul>
        </li>
        <li>
          Other games in the series, such as NHLPA '93 and NHL 96, and hacks that rearrange the game's data in other ways,
          are not supported.
        </li>
        <li>
          Some hacks store a count of defencemen that does not match the roster, or fill a roster with copies of
          one player. Check ROM mentions these as notes; they are how the hack was made, not mistakes. Adding or
          removing a player, or changing the number of forwards, sets the defence count to fit the roster.
        </li>
        <li>
          Team logos and banners can be replaced, and on NHL 94 player photos and the announcer's picture. On the Genesis the
          title screen picture and the rink can be replaced too, and in NHL 94 also the splash screen, the main menu
          background, the Stanley Cup screen&apos;s background and cup, and the side-on scoreboard. On the SNES the main menu background, the rink and the pause side
          view can be. Other graphics, such as the players on the ice, cannot.
        </li>
        <li>
          So that the game will run a changed ROM, the editor turns off the game's own check that the ROM is
          unchanged, as NOSE does.
        </li>
      </ul>

      <h3 id="help-snes">The SNES game</h3>
      <p>
        NOSE4Web also opens NHL 94 for the SNES, the original game and league ROMs built on it. The SNES game keeps
        its players, lines and team ratings just as the Genesis game does, so most of the editor works the same:
        rosters, lines, team names, the six team ratings, team colours, spreadsheet files, project files, the league
        page, trades, bulk changes, importing a team, checking the ROM, changes and comparing.
      </p>
      <ul>
        <li>
          <b>Overall shown:</b> the team overall on the matchup screen and the player cards is a stored number, so it
          does not change when the players do. It is on the team page and in the Teams spreadsheet, and{' '}
          <b>Bulk changes</b> can set every team's to its roster's average.
        </li>
        <li>
          <b>Ovr</b> for players is worked out as the SNES game does it on its roster screens. For skaters that is
          the same as on the Genesis; a goalie can come out one higher, as the SNES rounds differently.
        </li>
        <li>
          <b>Team colours:</b> each team has a white home strip and a dark away strip of 16 colours, shown on the
          game's own players, drawn from the ROM. The SNES has 32 levels of each of red, green and blue where the
          Genesis has 8. The first colour is never used on the players. The Teams spreadsheet has them too. Colours
          do not come across from a Genesis ROM, as the two games use their colours differently.
        </li>
        <li>
          <b>Hacks:</b> the SNES Hacks page works like the Genesis one, each hack explained beside its setting. A hack
          is only changed if that part of the ROM is as the original game or the hack has it. It has:
          <ul>
            <li>
              From NHL94SNESVault, by McMarkis and its contributors: the <b>hot and cold bug fix</b> (in the original
              game a bug puts about half of every player's ratings at the maximum each game, whatever they are in
              the ROM; the fix makes the ratings you set the ones that play), defence control on from the start (among
              the recommended hacks, as leagues play with it),
              one-minute penalties, 30-second periods, no interference penalties, no penalty shots, no goal posts,
              skipping the intros, the extra attacker fix, any skater at any position in Edit Lines, showing the
              maximum boost in Edit Lines, and pulling the goalie with L+R (the last two in NOSE4Web's versions,
              which fix gaps in the Vault's), and the bodycheck counts for each player, shown in Player Stats (sorted by
              them too, where the Vault's sorts by penalty minutes; nhl94online.com can still read the counts).
            </li>
            <li>
              On McMarkis's SA-1 and 32-team builds, which are laid out differently, the editor still finds the
              hacks, including those first made for the original game (the extra attacker fix, any skater at any
              position, the maximum boost, the L+R goalie pull and the injury risk, each tested in the game on those
              builds by the NHL94 Match Viewer project). NOSE4Web's fighting and bodycheck counts are not offered
              there, as those builds have their own.
            </li>
            <li>
              As on the Genesis: the power play and penalty kill, comeback bonus, faceoff spot, second-assist and
              regained-puck assist fixes, the computer forwards' awareness option, counting stick deflections as
              shots, the extra period length with its own 99-minute overtime, and Ron Barr's pick, every game or by a coin flip.
            </li>
            <li>
              The SNES's own: penalty shot fixes (a penalty shot whistled dead because the net was knocked off, or
              because the loose puck stood still for two seconds, is no longer taken again), and a Y button fix (a
              skater in a move that locks them, such as being knocked down, can no longer hook or hold with Y).
            </li>
            <li>
              More SNES fixes, each found by a league member or the NHL94 Match Viewer project:{' '}
              <b>B button while checking or bursting fix</b> (B could pick your own skater mid-check or mid-burst, who
              can then neither poke nor hand over, so nothing happened; now it switches to the next best skater) and{' '}
              <b>L and R defenceman pick while busy fix</b> (L and R were ignored while your skater was checking, bursting, down, hooking
              or holding; now they take the defenceman),{' '}
              <b>one-timer that never fires</b> (a one-timer whose pass came too late left the player swinging with the
              puck and never shooting) and <b>shot that never fires</b> (a shooter who gathered the puck again during
              their wind-up after it was knocked loose never shot), all recommended. <b>No icing within the crease</b>{' '}
              (recommended): a puck crossing the goal line within the crease's width is not icing, as on the Genesis.
            </li>
            <li>
              Hits and energy, as on the Genesis, with an <b>Energy from hits only</b> button, and{' '}
              <b>energy takes all of a skater's speed</b>, which the SNES needs for that: in the original game an
              empty skater keeps half their speed.
            </li>
            <li>
              <b>Goalie poke check reaches the ice</b>: in the original game a goalie's poke (X) straight up or down
              the ice never reaches the puck; with this on it knocks it loose, as a sideways poke can. Recommended.
            </li>
            <li>
              <b>Fighting</b>: McMarkis's port of the NHLPA '93 SNES fights, built in with their permission, with a
              bonus to every player's fighting rating (2 by default, as in their patch; higher makes fights more common).
              It makes a 1 MB ROM 2 MB. Turning it off gives the ROM back as it was. It is for ROMs built on the original
              game, not McMarkis's SA-1 and 32-team builds, which have fights of their own. The two fighters' majors
              offset, so the teams stay at full strength while they sit (or play 4 on 4, with <b>Fights 4 on 4</b>). A
              player hurt in a fight is out for the rest of the game, and a fighter stays with the controller that already
              has them. If your ROM has an earlier version of it, press <b>Put in NOSE4Web's version</b> under Fighting.
              Tested in the game by the NHL94 Match Viewer project.
            </li>
            <li>
              <b>Overtime until a goal in the regular season</b>: a regular-season game still tied after its 5:00
              overtime plays more overtime until someone scores, as a playoff game does, instead of ending in a tie.
              As on the Genesis; tested in the game by the NHL94 Match Viewer project.
            </li>
            <li>
              <b>A shootout for tied regular-season games</b>: the game's own shootout, after one overtime or straight
              after period 3, as on the Genesis. The winners get one goal more on the scoreboard, the stats and scoring
              summary are the game's, and Exit Shootout is locked while it plays, as leaving would throw away the whole
              game. Tested in the game by the NHL94 Match Viewer project on the original game, Classic, and the 32-team
              and SA-1 builds. On McMarkis's 2 MB builds the shootout freezes in its first round when the computer
              plays both sides (their own Shootout mode does too, with or without NOSE4Web); with a person on a team
              it plays normally, as in every league game.
            </li>
            <li>
              <b>Injuries</b>: the Genesis choices, from never to a long fall instead. Tested in the game by the NHL94
              Match Viewer project on the original game and the SA-1 build.
            </li>
            <li>
              <b>Referee strictness</b>: the Genesis's five levels, from very lenient (about half the calls) to very
              strict (about twice); goalie interference changes in whole steps (half to twice). For every build.
              Tested in the game by the NHL94 Match Viewer project.
            </li>
            <li>
              <b>3 on 3 or 4 on 4 overtime</b>: as on the Genesis, in the regular season or every overtime; a team always
              has at least three skaters. For the original game, league ROMs built on it, and McMarkis's 32-team and
              SA-1 builds. Tested in the game by the NHL94 Match Viewer project on the original game and the SA-1 build.
            </li>
            <li>
              Many more options, each explained on the Hacks page: penalty and fighting penalty times, fight
              momentum, one fight a game, fights from late checks, instigator penalties, fight injuries, B-checks with penalties off, hybrid
              icing and no icing, the injured sitting out the shootout, shootout shooters from Sc1, a three-round shootout, playoffs from round 2, giveaways and takeaways, blocked shots, time on ice, three stars, the intermission
              report, organ music after a pause, a replay after a goal, a real-time clock, choppy ice, clutch time, the goalie and skating
              settings, the open net shot fix, the return from the penalty box fix (recommended), the penalty freeze fix
              (recommended), the stars fix for teams of 26 (recommended), line changes after a penalty shot, posts counted for the right team, the SA-1 timing fixes and the computer goalie save fix for SA-1 builds (recommended), and the line
              options (the NLC line, line changes Off playing Sc1, the
              line change box time and line names).
            </li>
          </ul>
        </li>
        <li>
          <b>Logos</b>, on the team page, to export as PNG images and import again, to draw in the editor (see Logos
          and banners), or to copy to another team:
          <ul>
            <li>
              The <b>team logo</b>, on the matchup, setup and player card screens, has 15 colours of its own, taken
              from the image you import, and can use at most 36 different squares of 8 by 8 pixels (empty squares and
              repeats, even flipped ones, are free). In the original game all the logos share one space, so a logo
              more detailed than the one it replaces fits only if others take less; the editor packs the other logos
              more tightly, without changing how they look, when that helps. ROMs rebuilt with more teams keep each
              logo apart, so a bigger one simply goes into free space.
            </li>
            <li>
              The <b>centre ice logo</b> is drawn in the rink's colours, two rows of 15 that every team shares, faded
              as if seen through the ice; each 8 by 8 square of it uses whichever row suits it best. It can use as
              many different squares as the largest original centre ice logo (exact repeats are free, flipped ones are
              not). It may also be another size, in whole squares, if it has no more of them than the one it replaces
              (64 by 32 for 48 by 48, say); the game centres it. In McMarkis's SA-1 builds each team's centre ice logo
              has 15 colours of its own instead, and an imported one is matched to them.
            </li>
            <li>
              While you draw, each logo shows how many different squares it uses against the most it may have, and
              says plainly when a stroke would take it over. The centre ice logo is shown on the rink as you draw,
              with its colours listed by row and the rows it uses marked.
            </li>
          </ul>
        </li>
        <li>
          <b>Banners:</b> the SNES game has no picture banners. A team's banner is a block of colour with its name
          lettered on it, its <b>Banner name</b>, which is separate from the team's other names and also shows in the
          playoff bracket. It follows the place name while the two are the same, and can be shortened on the team
          page. All the banner names share a little room; in the original game they share it with the rosters, so
          there Check ROM says if they need more, and a 32-team ROM has plenty. The banner's 16 colours, its{' '}
          <b>Name banner colours</b>, are below the logos, with the banner shown as the menus draw it: 2 to 14 fill
          the block in two runs of shades (2 to 7 and 8 to 14), 15 is its frame, and 7 and 8 also colour the stripes
          on the player card's team page. <b>Use the banner of</b> gives a team another team's banner colours, and
          its banner name unless you turn it off.
        </li>
        <li>
          <b>Import a team</b> brings a team's banner name and colours, and its logos: the team logo, the centre ice
          logo (matched to the colours this ROM draws it in) and the score logo.
        </li>
        <li>
          <b>Score logos:</b> McMarkis's 32-team builds show a small logo for each team in the score box during
          play, where the original game prints the team's three letters. Where a ROM has them, the team page has a{' '}
          <b>Score logo</b> section: export it, import one (of any size, shrunk to fit; as drawn at 24 pixels wide and 16
          high, or 13, the logo without the gap under it), or draw it, in the box's black, its white ring and 10 colours of its own taken from the
          image. Each team's buttons act on that team only: <b>Show Boston's letters instead</b> (with the team's own
          name) has it show its letters, as the original game does, while every other team keeps its logo; then{' '}
          <b>Give Boston a score logo</b> makes it one again from its team logo. The original game has no score
          logos, but the editor can add them to it and to ROMs built on it: <b>Add score logos for every team</b>, on
          any team's page, adds McMarkis's score logos (adapted with their permission) and gives every team one made
          from its team logo, to touch up or replace. The power play box by the clock shows the logo too.{' '}
          <b>Take score logos out of this ROM</b> puts the ROM back as it was. The horizontal scoreboard keeps its
          name banners.
        </li>
        <li>
          <b>Game settings:</b> as for the Genesis: the clock, the main menu's starting choices, how many teams the
          menu offers, the penalty and stoppage messages, and the 32 playoff draws. The clock's fourth period length,
          30 seconds, is offered on the menu by the 30-second periods hack. Overtime in the regular season is 5
          minutes; in the playoffs an overtime period is as long as the others. In the playoff modes the menu shows
          the Home line as Team and hides the Visitor line. Under the clock, <b>Computer pulls its goalie</b> sets
          when a team the computer controls pulls its goalie in the third period: when behind by 1 up to how many
          goals, with how many seconds or less left (1 to 2 goals and 60 seconds in the original game; 0 goals for
          never), the same two numbers as NHL94SNESVault's setting. The penalty minutes are the length of each
          penalty, which the one-minute penalties hack changes. A message cannot be longer than the room the game
          gives it. In a draw the 16 teams are in the order of the playoff tree.
        </li>
        <li>
          <b>Rink colours:</b> the SNES rink has 128 colours in eight rows of 16, and the page draws the whole rink
          from the ROM in them, with the home team's centre ice logo in its middle and the players on the benches in
          the two teams' uniform colours (pick the teams above it). Rows 0 and 1 colour the ice, its lines, the
          boards and the crowd; rows 5 and 6 are the centre ice colours every team's logo is drawn in, unless it has
          its own; rows 4 and 7 are not drawn on the rink. Rows 2 and 3 are not offered, as the game puts the teams'
          uniform colours there for every game. The game also uses some of these colours for other graphics, so a
          change can show there too.
        </li>
        <li>
          <b>Space:</b> in the original game the teams fill the room the game gives them, but the editor can also use
          some spare room next to it: enough for about 70 more players in the original game, and much more in the
          32-team ROM. Teams that no longer fit in the usual place move into that room, and back again if they fit
          once more. The top bar shows how much room there is in all.
        </li>
        <li>
          <b>Rebuilt ROMs:</b> some SNES ROMs are rebuilt with another number of teams, such as one with all 32 of
          today's NHL teams, and are laid out differently; its later builds are for the SA-1 chip, which emulators
          and flash carts run. The editor finds the teams, colours and hacks in them anyway. If a ROM was opened
          with an intro already skipped, the skip cannot be taken out. The SA-1 builds run the game twice as often
          as the original, so some things happen twice as fast; the <b>SA-1 timing fixes</b> on the Hacks page put
          them back to the original's pace.
        </li>
        <li>
          <b>Importing</b> a team from a Genesis ROM brings its names, roster and lines, but not its colours.{' '}
          <b>Comparing</b> a Genesis ROM with an SNES one matches the teams by name, since the two games keep them in
          different orders, as does comparing two SNES ROMs with different sets of teams.
        </li>
        <li>
          Some copies of the ROM have an extra header from old copier devices. It is kept, so the file you download
          is the same kind as the one you opened. The ROM's checksum, which emulators report on (the game itself
          does not check it), is corrected when you download, if the ROM is a standard size.
        </li>
      </ul>
      <p>
        Keep a copy of the file you opened, and try the edited ROM in an emulator before your league plays it.
      </p>

      <h3 id="help-nhl95">NHL '95</h3>
      <p>
        NOSE4Web also opens NHL '95 for the Genesis: the original game and league ROMs built on it, such as the
        WN95HL's 34-team ROMs. NHL '95 keeps its teams, players and lines as NHL 94 does, so the editor works the same
        for rosters, names, jersey numbers, ratings, lines, team names and arenas, team and rink colours, playoff draws,
        period lengths, rules, the main menu's starting choices, spreadsheet files, project files, the league page,
        trades, bulk changes, importing a team, checking the ROM, changes and comparing. It reads NHL '95 as NOSE did,
        and the NHL94 Match Viewer project has checked it against the game.
      </p>
      <ul>
        <li>
          <b>H/F</b>: the shooting hand and fighting share one value, as in NHL 94, but the other way round: an odd
          value is a left-handed shot.
        </li>
        <li>
          <b>StH</b>: stick handling has sixteen steps, 0 to 15, where the other ratings have seven. Each is shown as
          its level from 0 to 6 (or the range the game displays), with its own number in brackets; in play the game groups them into seven (0, 1-2,
          3-5, 6-8, 9-11, 12-14, 15), and Ovr counts it that way.
        </li>
        <li>
          <b>Ovr</b> is worked out as the game does on its roster screen, and matches every overall in the original
          game. The league value and the notes on what each rating does in play are NHL 94's, so they are not shown.
        </li>
        <li>
          <b>Team colours</b>: NHL '95 uses a strip's 16 colours differently from NHL 94 (the jersey's main colour,
          the goalie's pads and mask, a stripe at the shoulders and waist...). Each is labelled with what it colours,
          as the NHL94 Match Viewer project found in the game, and the previews are NHL '95's own players and rink.
        </li>
        <li>
          <b>Between NHL 94 and NHL '95</b>: players copied from one and pasted into the other, or a team brought in from
          the other, keep their shooting hand and their stick handling as they played; a team's colours are moved to
          the part of the player they colour in the other game.
        </li>
        <li>
          <b>The main menu</b>: Team 1 and Team 2 (or Home Team and Away Team), period length, goalies, user records,
          penalties and line changes, and the play modes the game can start in.
        </li>
        <li>
          <b>As in NHL 94</b> (checked by the NHL94 Match Viewer project): the goalie boxes and forward count split the roster the same
          way, and only whether a goalie box is 0 matters; the six team ratings do the same jobs; and new playoffs
          freeze with a Team 1 that is in none of the playoff draws, which Check ROM looks for. One difference: a
          season remembers each team's forward and defence counts from when it started, so a change to them only
          affects seasons started afterwards.
        </li>
        <li>
          <b>Room</b>: the original game's teams have no spare room. <b>Add 16384 bytes of roster space</b> moves
          them to unused space in the ROM with 16 KB to spare, as the WN95HL's ROMs have; the ROM stays 2 MB. League ROMs
          that have moved their teams already have room of their own.
        </li>
        <li>
          <b>Logos</b>: each team's menu logo (48 by 48 pixels) and centre ice logo (48 by 32, in the home team's
          strip colours) can be exported, drawn and imported, as in NHL 94, on the team page and in Picture files. A menu logo
          has white, black and 9 colours of its own; its other colours are the team's stripe colours and colours every
          team shares. In the original game the menu logos are packed tight, so a detailed one needs{' '}
          <b>Give the logos more room</b> first; the WN95HL's ROMs have the room already. Logos can come from an NHL 94
          ROM with <b>Import a team</b>. Both tested in the game by the NHL94 Match Viewer project.
        </li>
        <li>
          <b>Banners</b>: each team's name banners, 88 by 16 pixels, replaced as in NHL 94. The <b>menu banner</b> is
          the location on Game Setup, in white, black and the team's two banner colours, which can be changed as in
          NHL 94. The <b>in-game banner</b> is the location with the stripes drawn in, on the line change, stats,
          standings and other screens, in colours every team shares. The <b>pause screen banner</b> is the team's
          nickname on the pause screen, 96 by 16 pixels, in the pause screen's colours. The WN95HL's ROMs have no menu
          banners of their own, so only the other two are offered there. In the original game the banners are packed
          tight, so a detailed one needs <b>Give logos and banners more room</b> first; the in-game banners are also
          limited by how much detail the playoff tree screen can hold. NHL
          94's banner lettering is not offered for NHL '95. Tested in the game by the NHL94 Match Viewer project.
        </li>
        <li>
          <b>Hacks</b>: NHL '95 has a Hacks page of its own. Every option on it is tested in the
          game by the NHL94 Match Viewer project, except those whose notes say <i>Not yet tested in the game</i>. It has no <b>Turn on the recommended fixes</b> button. It has:
          <ul>
            <li>
              Fixes: NHL 94's fixes where NHL '95 has the same code: the three assist fixes, the Aggression, power
              play and penalty kill, comeback bonus and computer forwards' awareness fixes, faceoffs on the dots,
              counting stick deflections as shots, the one-timer open net fix, the five-hole blind spot fix, the{' '}
              <b>rocket pass fix</b>, the runaway speed fix, the computer goalie pull fix, the pulled-goalie sniping
              fix (an option), the two penalty shot fixes, the computer centres' defence, goalie turning and bottom net
              shot aim fixes, and the short-handed lineup and line change freeze fixes. NHL '95's own are the <b>stick reach fix</b>,{' '}
              <b>skaters block the puck</b>, the <b>B button while your skater is down fix</b> (B switches skaters then too)
              and the <b>pass direction fix</b>, an option: in NHL '95 a pass now and then goes straight across, or back behind the passer, instead of to the teammate
              they are pointing at.
            </li>
            <li>
              Statistics: three stars, bodycheck statistics, time on ice in Player Stats, giveaways and takeaways, the
              intermission report, the shot map, the box-score QR code, and <b>blocked shots</b> (each skater's blocked shots counted, with a Player Stats page and, with
              giveaways off, a Game Stats row). Blocked shots needs Skaters block the puck, as pucks pass through
              skaters in the original NHL '95.
            </li>
            <li>
              Rules: NHL 94's overtime and shootout options: <b>overtime until a goal</b>, a <b>shootout</b> for tied
              regular-season games (after overtime or after period 3), the <b>NHL shootout</b> (three rounds, then
              sudden death), <b>3 on 3 or 4 on 4 overtime</b>, <b>shootout shooters from Sc1</b>,
              the injured sitting out the shootout and <b>playoffs from round 2</b>. Also the real-time clock, penalty time, no icing and hybrid
              icing, calls during a delayed penalty, even-up calls, B-checks with penalties off, the extra period length with its own
              overtime, and <b>Referee strictness</b>, NHL 94's five levels, from very lenient (about half the calls)
              to very strict (about twice).
            </li>
            <li>
              <b>Fighting</b>: Vancecookcobxin's fighting patch with a fix by the NHL94 Match Viewer project. It adds
              a Fighting setting to Game Setup (Off, On, or On - Arcade Mode), and a league chooses which it starts
              at. Players fight by their Fighting rating (in the H/F column): 71 or more to start a fight, 14 or more
              to fight back. The WN95HL's Season 18 ROM rates no one, so a league there raises some. With fighting
              on: fighting penalty time; <b>Fights 4 on 4</b>; <b>fight momentum</b> (the team whose player wins a fight gets +2 Agility
              and +2 Speed for its skaters for 90 seconds of play); <b>one fight a game</b> (a player who has
              fought cannot fight again that game); <b>late checks start fights</b> (a player who checks the same
              opponent twice after a whistle starts a fight with them); and <b>instigator penalties</b> (as in the
              fighting patch, only or always after the whistle, in every fight, or never).
            </li>
            <li>
              Energy and injury risk: injuries, and NHL 94's energy settings, hits and energy included.
            </li>
            <li>
              Goalies, and skating and the puck: NHL 94's goalie settings, goalies who let some shots through, shots that
              go where they are aimed, no bobbled pucks, no flip passes, the speed burst, stopping and turning, puck
              friction and choppy ice.
            </li>
            <li>
              Ratings: three of NHL 94's options: the <b>base weight</b> (the pounds a weight of 0 stands for, which
              the editor then reads weights by), the <b>hot and cold range</b> and <b>clutch time</b>. NHL 94's 0 to
              15 ratings and its hot and cold bonus choices are not offered: NHL '95 works out and shows ratings
              differently.
            </li>
            <li>
              Edit Lines, looks and sound: any skater at any position, organ music after a pause, a replay after a goal,
              and NHL 94's line options:{' '}
              <b>The NLC line when no line is chosen</b>, <b>Line changes Off plays Sc1</b>, <b>Line change box time</b>{' '}
              and <b>Line names</b>. NHL 94's Hold A to change lines is not needed: holding A in NHL '95 already opens the
              line change box and keeps the puck.
            </li>
          </ul>
        </li>
        <li>
          <b>Organ songs</b>: as in NHL 94, on the Music page: each of NHL '95's 36 songs can be played, saved
          as a MIDI file, replaced with a MIDI file of your own (at most seven notes at once, as NHL '95's own songs have, on the organ) and put back;{' '}
          <b>Used by</b> shows the teams that have it. Any of the songs can be replaced. Each team page chooses its six
          songs, and the songs file on the Spreadsheet files page numbers them 1 to 36. NHL '95's songs are NHL 94's tunes, and are named as
          NHL 94's are. Tested in the game by the NHL94 Match Viewer project.
        </li>
        <li>
          <b>Not offered for NHL '95</b>: NHL 94's Hacks page (NHL '95 has its own, above), player photos, score logos,
          the announcer picture and Ron Barr's text, the title screen credits, the splash screen, the main menu
          background, the Stanley Cup screen, the side-on scoreboard, and moving teams, which were all made for NHL 94's
          code.
        </li>
      </ul>

      <h3 id="help-credit">Credit</h3>
      <p>
        NOSE4Web is based on NOSE, the NHL Old Skool Editor for Windows, written by wboy. Its understanding of how
        these games store their data comes from NOSE.
      </p>
      <p>
        Many of the Genesis hacks are the work of smozoma (Michael Capewell), ported from their program smozROM with
        their permission, as is the table of weights by season. Others come from guides on the NHL94 forums, each
        credited beside it on the Hacks page (among them chaos, TheTome, CoachMac, clockwise, kingraph, Drezz,
        AdamCatalyst, Sean and McMarkis, whose Genesis patches gave the fourth period's overtime). Most of the fixes,
        and every hack's test in the game, are the NHL94 Match Viewer project's.
      </p>
      <p>
        Fighting on the Genesis is chaos's fighting patch, made by chaos with McMarkis and AbdulBCRT
        (github.com/Chaos81/nhl94-patches), under the MIT licence: Copyright (c) 2025 Chaos81. Fighting in
        NHL '95 is Vancecookcobxin's patch, with a fix by the NHL94 Match Viewer project. Head bleeding follows
        NHLPA '93's. Fighting on the SNES is McMarkis's port of the NHLPA '93 SNES fights, built in with their
        permission, with their fix keeping a player hurt in a fight out for the game; the SNES time on ice count and
        Player Stats page are theirs too, adapted with their permission. McMarkis's own SNES builds (32 teams, 60 FPS, fighting, the SA-1 chip) are their releases; NOSE4Web
        edits them and puts its hacks into them, and the score logos it can add to the
        original game are adapted from theirs, with McMarkis's permission.
      </p>
      <p>
        The Play hacks on that page come from findings posted on the NHL94 forums: the C-then-B check finding and
        the goalie's range by smozoma; the goalie's hold time by clockwise and smozoma; energy, the speed burst and
        stopping and turning by wboy, with Tony H; and the real-time clock by Brodeur30, smozoma, kingraph and
        AverageRangersFan.
      </p>
      <p>
        What the ratings do in play, what the team ratings do, the weight bug and C-then-B fix, the rocket pass, and the Aggression and comeback bonus bugs come from
        the{' '}
        <a href="https://github.com/nhl94dotcom/NHL94MatchViewer" target="_blank" rel="noreferrer">
          NHL94 Match Viewer
        </a>{' '}
        project, which found them in abdulahmad's disassembly of the game.
      </p>
      <p>{ROM_BOT_CREDIT} If you post a ROM with the bot in it, please include this credit.</p>
      <p>{SNES_ROM_BOT_CREDIT} If you post a ROM with the bot in it, please include this credit.</p>
      <p>{SPEED_UP_CREDIT} If you post a ROM with the speed-up in it, please include this credit.</p>
      <p>
        What the editor knows of the SNES game comes from the community's disassemblies of NHL 94 for the SNES:{' '}
        <a href="https://github.com/abdulahmad/NHL94SNES" target="_blank" rel="noreferrer">
          NHL94SNES
        </a>{' '}
        by abdulahmad, with chaos, StaticEck, McMarkis (Mhopkinsinc) and Drezz, and special thanks to smozoma and
        kingraph; and{' '}
        <a href="https://github.com/Mhopkinsinc/NHL94SNESVault" target="_blank" rel="noreferrer">
          NHL94SNESVault
        </a>{' '}
        by McMarkis (Mhopkinsinc) and its contributors, whose patches are the SNES hacks; and from the SNES findings
        of the NHL94 Match Viewer project.
      </p>
      <p>
        NOSE4Web is free software, released under the GNU General Public License, version 3 or later. It comes
        with no warranty. Its source code is at{' '}
        <a href="https://github.com/nhl94dotcom/NOSE4Web" target="_blank" rel="noreferrer">
          github.com/nhl94dotcom/NOSE4Web
        </a>
        .
      </p>
    </main>
  )
}
