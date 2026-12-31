import { MAX_ROSTER } from './core/roster'

// Questions people ask, answered short, with where to look for more. The labels quoted are the pages' own: keep them
// in step when a page changes.

export function FaqPage() {
  return (
    <main className="team help" data-no-tabs>
      <h2>FAQ</h2>
      <p className="note">
        Short answers to common questions. Walkthroughs has the common jobs step by step, and Help says what each page
        does.
      </p>
      <dl>
        <dt>Is my ROM sent anywhere?</dt>
        <dd>No. It is read and changed in this browser tab only, and no ROM comes with the site.</dd>

        <dt>I closed the tab. Is my work gone?</dt>
        <dd>
          No. Open the site again in the same browser and choose <b>Continue editing</b>. Clearing the browser's site
          data loses it, so for safety, or for another computer, save a project file (<b>Project file</b>, then{' '}
          <b>Save project file</b>).
        </dd>

        <dt>A page says "This part of the page could not be shown". Is my work gone?</dt>
        <dd>
          No. Something went wrong drawing that page only: your ROM and every change are still there. Choose another page
          on the left, or <b>Try again</b>. <b>Copy the details</b> and send them, with the page, the section you clicked
          and the ROM, so that it can be fixed. If it says the page could not be loaded, the site was updated while
          your tab was open: reload, then choose <b>Continue editing</b>.
        </dd>

        <dt>What is the difference between the ROM, a project file and a patch?</dt>
        <dd>
          The downloaded ROM is the game to play, with every change in it. A project file is your work without the ROM:
          open the same ROM, then the project file, to carry on, on any computer. It also keeps what a ROM cannot: the
          free agents, the season's starting point and your league's rules. A patch (<b>Download patch</b>, .ips) holds
          only your changes, for players who have the ROM you started from.
        </dd>

        <dt>My changes don't show in the game.</dt>
        <dd>
          Check that you chose <b>Download ROM</b> and opened the new file in the emulator, not the old one; downloads
          with the same name can get a number added, such as <i>Season_12 (1)</i>. Hacks change nothing until you
          choose <b>Apply</b> on the Hacks page. Then start a new game from the menu: a game loaded from a save state
          made earlier can still have the old rosters.
        </dd>

        <dt>Undo: what does it take back?</dt>
        <dd>
          The last change, on any page. A whole season brought in, a trade, or an Apply on the Hacks page is one step.{' '}
          <b>Redo</b> brings it back.
        </dd>

        <dt>Why do the ratings show as 0 to 6?</dt>
        <dd>
          The game plays each rating as one of seven steps, and 0 to 6 is the plainest way to show them. Choose the
          game's ranges under <b>Show attributes as</b> if you prefer what the player cards say.
        </dd>

        <dt>It says 0 bytes free. Is something wrong with my ROM?</dt>
        <dd>
          No. The original game has no room left for longer names or more players, and that is all the figure counts.
          Ratings, numbers, lines, colours and pictures don't need it. Use the <b>roster space</b> button beside it only
          when you want longer names or more players.
        </dd>

        <dt>I renamed a team and its banners still show the old city.</dt>
        <dd>
          On the Genesis the banners are pictures. On NHL 94, the note under the team's names has a button that puts the
          new location on them. On NHL '95, change them under <b>Logos and banners</b>. On the SNES the banner shows
          the <b>Banner name</b> on the team's page, which follows the location as you type it; if it still has the old
          city, type the new one there. Logos are pictures on every game: import your own, of any size.
        </dd>

        <dt>Why can't I add a player, or make a name longer?</dt>
        <dd>
          A team holds at most {MAX_ROSTER} players, so the <b>Add forward</b>, <b>Add defenceman</b> and{' '}
          <b>Add goalie</b> buttons are greyed out at {MAX_ROSTER}. Names and
          players also share one fixed room in the ROM: the figure at the top of the page says how much is left. When
          the editor can make more room, a button at the top offers it, such as <b>Add 934 bytes of roster space</b>.
          Otherwise, shorten a name somewhere else. Help's <i>Space in the ROM</i> has more.
        </dd>

        <dt>A team is missing from the Game Setup menu.</dt>
        <dd>
          The menu offers only the first teams in the team list, as many as <b>Teams in the menu</b> on Game settings
          says. Raise that number, or move the team up with <b>Move teams</b> on Bulk changes. Not on NHL '95.
        </dd>

        <dt>A hack says "This ROM has an earlier version of it".</dt>
        <dd>
          NOSE4Web has improved that hack since it went into this ROM (Clockwise's stick tape, giveaways, the season
          shootout and others). <b>Put in the current version</b> beside it (on the SNES,{' '}
          <b>Put in NOSE4Web's version</b>) updates it; nothing else changes, and Undo takes it back.
        </dd>

        <dt>A hack is greyed out and says this ROM has other changes there.</dt>
        <dd>
          Something other than the original game's code is where that hack goes, so NOSE4Web leaves it alone rather than
          risk breaking it: another tool's patch, or a build of the game it does not know yet. If you think the option
          should work on your ROM, send the ROM: often NOSE4Web only needs to learn that build.
        </dd>

        <dt>Which bug fixes should a league use?</dt>
        <dd>
          On NHL 94's Hacks page (Genesis and SNES), <b>Turn on the recommended fixes</b> picks the ones most leagues
          use. NHL '95's Hacks page has no such button: choose from its <b>Fixes</b>. Each option says whether the NHL94
          Match Viewer project has tested it in the game, so you can try the others on their own first.
        </dd>

        <dt>Can we have fighting?</dt>
        <dd>
          Yes, on all three games: <b>Fighting</b> on the Hacks page. McMarkis's 32-team and SA-1 builds for the SNES have
          it already. Only players with a high enough fighting rating fight, so a league may need to raise some. The
          options beside it set how long a fight's penalty keeps players in the box and whether play goes to 4 on 4, among
          others.
        </dd>

        <dt>Can a tied game go to a shootout, or more overtime?</dt>
        <dd>
          Yes, on all three games. On the Hacks page, under Rules, a tied regular-season game can play overtime until a
          goal, or go to a shootout, with 3 on 3 or 4 on 4 overtime if you like. The lengths of the periods and overtime are under{' '}
          <b>Clock</b> on Game settings.
        </dd>

        <dt>Does it work with NHL '95?</dt>
        <dd>
          Yes, for the Genesis game, and league ROMs built on it. It has a Hacks page of its own. A few things are NHL 94
          only, such as player photos and score logos: Help's <i>NHL '95</i> lists them.
        </dd>

        <dt>Can the game show stats between periods?</dt>
        <dd>
          Yes, on all three games: <b>Intermission report</b> on the Hacks page, under Statistics.
        </dd>

        <dt>The same player is rated very differently in two seasons. Is that right?</dt>
        <dd>
          Yes. Real NHL season rates each player from that one season's stats, against that season's players. A rookie
          season and a scoring-title season give very different ratings, as they should. Walkthroughs'{' '}
          <i>How Real NHL season rates players</i> has the whole method.
        </dd>

        <dt>Can I make a real NHL season from my league's ROM?</dt>
        <dd>
          Start from the original game, or on the SNES the original or McMarkis's SA-1 build. A league ROM with code changes of its own may not
          take one as cleanly. To keep your league's teams and only give the players a season's ratings, use{' '}
          <b>Re-rate the players this ROM has</b> on Real NHL season.
        </dd>

        <dt>A team from a real season shows another city's banner or logo.</dt>
        <dd>
          Real NHL season puts each team where its franchise is in the ROM, so the 1987-88 Minnesota North Stars go where
          the original game has the Dallas Stars. On NHL 94 for the Genesis their banners are lettered with their city;
          the notes after bringing the season in name every team still showing another city's banner (always on the
          SNES) or another team's logo. Change those on the team's page, under <b>Logos and banners</b> (on
          the SNES, <b>Logos</b>, and the <b>Banner name</b> box for the banner), or bring the pictures from another ROM
          with <b>Import a team</b>.
        </dd>

        <dt>Can I change the music?</dt>
        <dd>
          Yes, on the <b>Music</b> page: the organ songs the teams play and the game's other music.{' '}
          <b>Replace…</b> puts a MIDI file of your own in; <b>Edit…</b> opens a piece in the music editor, to change its
          notes on a piano roll first. Walkthroughs' <i>Change a song or the game music</i> takes you through it. On
          the Genesis (NHL 94 and NHL '95), <b>Goal sounds</b> on the Music page picks the sound of each home team's
          goals: the siren, the end of period horn, the crowd cheering or no siren, with one choice for visitors' goals.
        </dd>

        <dt>How do I make SNES player photos look good?</dt>
        <dd>
          Crop a clear, evenly lit photo to the head and shoulders, and choose <b>Import…</b> under the player on the team's
          page; don't shrink it yourself. The preview gives the face the game's skin tones. Move <b>Brightness</b> and{' '}
          <b>Contrast</b> until it looks right, choose <b>Use this photo</b>, and touch it up with <b>Draw…</b>. Help's{' '}
          <i>Player photos</i> has more.
        </dd>

        <dt>Can I carry my league's whole look to another ROM?</dt>
        <dd>
          Yes: <b>Picture files</b>, <b>Export all pictures</b>. The zip holds every team's logos and banners, the player
          photos, and in a screens folder the title screen, the main menu background, the Stanley Cup screen, the rinks and the side-on scoreboard. Open the other ROM,
          and import the zip on its Picture files page; pictures that already match are skipped.
        </dd>

        <dt>Can I change the title screen?</dt>
        <dd>
          On the Genesis, NHL 94 and NHL '95, yes: <b>Title screen picture</b> on the Game settings page, under
          Pictures. Export the picture as a PNG, edit it or make your own, and import it. The NHL shield, NHLPA logo and
          lettering slide in over it, and the credits roll. On NHL 94 the Hacks page can leave each of those out:{' '}
          <b>No NHL shield on the title screen</b>, <b>No NHLPA logo on the title screen</b> and{' '}
          <b>No “NHL Hockey 94” on the title screen</b>, so the picture can carry your league's own name. On both Genesis games,{' '}
          <b>A logo of your own</b> below the picture paints your own logo into it. Not on the SNES, though its main menu
          background can be changed (Game settings, Pictures).
        </dd>

        <dt>Can each team have its own rink?</dt>
        <dd>
          Partly. On NHL 94 for the Genesis, <b>Each home team's rink colours</b> on the Rink colours page gives each home
          team its own boards trim and red markings. The rink's other colours are shared with the score box, the clock,
          the EA logo and the crowd, so they stay the same for every team. The rink's picture itself (Import a PNG) is
          the same for every team. On NHL '95 and the SNES, <b>Each home team's crowd colours</b> dresses the home crowd
          in two of the team's colours instead. A <b>Rink theme</b> (NHL 94: Outdoor, Empty arena) is the same for every
          team.
        </dd>

        <dt>Can I put ads on the boards?</dt>
        <dd>
          Yes, on all three games: <b>Rink colours</b>, <b>Export as PNG</b>, then <b>Import a PNG…</b>, or draw them
          here with <b>Edit the rink…</b>. The walkthrough <i>Ads on the boards</i> takes you through it. On NHL 94 for the
          Genesis the side-on scoreboard (pause and intermission) can have ads too, and on the SNES so can the pause
          scoreboard's side view, in the rows below the rink. Both can be drawn here too:{' '}
          <b>Edit the side-on scoreboard…</b> (Genesis) and{' '}
          <b>Edit the pause side view…</b> (SNES).
        </dd>

        <dt>Why do some fans or crowd move over my drawing?</dt>
        <dd>
          On the Genesis, the fans who jump are sprites the game draws over the stands. Those over stands you change are
          hidden; <b>Show the fans</b> hides or shows each one, and on NHL 94 <b>No fans in the stands</b> (Hacks page)
          hides them all. On the SNES the crowd moves by the game redrawing its own squares: a square you draw over stops moving.
        </dd>

        <dt>Why did squares elsewhere on the rink change (yellow outlines)?</dt>
        <dd>
          The rink was full, so to make room a stroke (at most 16 squares) or <b>Make it fit</b> merged nearly matching
          squares with the closest ones. Undo takes it back.
        </dd>

        <dt>Why does one team's bench look different (pink or brown)?</dt>
        <dd>
          The shadows at the bench players' legs are drawn in each team's colour 2, and that team's differs. On NHL 94 for the Genesis,
          pick one colour for <b>The bench players' shadows</b> on Rink colours, and both benches match.
        </dd>

        <dt>Can the floor of the benches be grey instead of the ice's colour?</dt>
        <dd>
          On NHL 94 for the Genesis, yes: <b>The benches' floor</b> on Rink colours picks one of the rink's own colours for it, and the
          game draws it behind the seated players, in play and in replays. A picture with the floor painted in one of the
          rink's colours does the same when imported: the floor becomes <b>The benches' floor</b> and the players keep
          their team colours. Painting the floor in Edit the rink doesn't: those squares take the rink's colours.
        </dd>

        <dt>I painted over the benches and the players lost their team colours. How do I get them back?</dt>
        <dd>
          A bench square holds the floor and the seated players together, and paint in a colour the teams do not all
          share moves the whole square to the rink's colours. On NHL 94 for the Genesis, open Rink colours, The whole rink, and use{' '}
          <b>Copy the benches from another ROM…</b> with the original game's ROM (or your league's from before): both
          benches, on both rinks, come back as that ROM has them, and the rest of your rink stays as it is. Importing the original game's picture does not work for an edited ROM, as the
          benches in a picture are in that ROM's team colours.
        </dd>

        <dt>I imported my rink picture and my penalty boxes or benches went back to the original game's.</dt>
        <dd>
          A picture drawn on the original game's export has the original's benches and penalty boxes in it. On NHL 94 for the
          Genesis, leave <b>Keep this ROM's benches and penalty boxes</b> ticked (Rink colours, The whole rink) when you import:
          they then stay as your ROM has them. Benches or boxes you drew yourself in the picture (grey penalty boxes, say)
          still go in. A zip from <b>Export all pictures</b> imported on Picture files brings its
          benches and penalty boxes with it, as it carries a whole look to another ROM. To bring back ones already lost, use <b>Copy the benches from another ROM…</b>{' '}
          with <b>and the penalty boxes</b> ticked, and your league's ROM from before the import.
        </dd>

        <dt>Can each team have its own song before the game?</dt>
        <dd>
          On the Genesis, yes: <b>Pre-game songs</b> on the Music page picks the music the matchup screen plays
          when each team is at home. Organ songs play once and stop; the game's own music plays until the game starts.
          Not on the SNES, whose matchup screen keeps the menu music playing.
        </dd>

        <dt>Why does the music editor show red on the game's own songs?</dt>
        <dd>
          Red marks where more notes sound at once than NOSE4Web puts into the ROM: 4 on the organ in NHL 94 and on the
          SNES, 7 in NHL '95, and the console's own limits for the game music. The game's own songs were written with
          more in places, and the console drops some of them as it plays. Where there is red, the extra notes (usually
          the lowest) are left out or cut short when the piece goes in.
        </dd>

        <dt>Can NOSE4Web make our league's schedule?</dt>
        <dd>
          Yes: <b>Schedule maker</b> on the League page. Tick the teams, say how often each pair meets (more often within a
          group, if you give teams groups), and save the games as a spreadsheet for your site. It shares home and away
          out evenly and never has a team play twice in one game day. The ROM is not changed.
        </dd>

        <dt>Does it work with 3 on 3, 2 on 2 and other league ROMs?</dt>
        <dd>
          Yes, for editing: most league ROMs built on the original games open like any other, including the SNES 2 on 2
          and pond hockey (3 on 3) ROMs. A ROM that leaves positions empty on every line keeps them empty when the
          editor builds lines. Help's <i>Supported ROMs and limits</i> lists what is known not to work.
        </dd>

        <dt>Why do SNES players play better than their ratings?</dt>
        <dd>
          Because of the SNES game's hot and cold bug, about half of every player's ratings are at the maximum each
          game, whatever they are in the ROM. The Hacks page has a fix for it, for leagues that want it. Help's{' '}
          <i>What the ratings do in play</i> explains it.
        </dd>
      </dl>
    </main>
  )
}
