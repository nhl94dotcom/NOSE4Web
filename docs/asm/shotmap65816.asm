; NOSE4Web's shot map, NHL '94 SNES (65816): the same feature as the Genesis's (docs/asm/shotmap68k.asm).
; Assembled with asar 1.91 for each RAM layout (!SA1 0: retail and the 2 MB LoROM builds; 1: the SA-1 builds) at
; two places, $80:8000 and $81:8123 (src/core/snesshotmap.ts takes the differences as the words and banks to move):
;   asar -DSA1=0 shotmap65816.asm out.sfc   (and -DORG=$818123)
; NOSE4Web puts in the trampolines' jml targets, fills Params and adds the tables (the rink's and the font's tiles,
; BG2's map, the colours) and the menu's lists and item after the code.
;
; Every shot is noted where it was taken: doshot notes it as missed, then it becomes a save or a goal where
; ChkShotStat counts it (sf2shot set, the clock running), blocked where it hits the body of a skater of the other team
; first (puckbody's jsl a2touchpuck, as the Blocked Shots option counts a block; the user's choice, 2026-12-16). A
; goalie's or a teammate's touch, or another skater's stick or catch, leaves it missed. A goal with no shot pending (a
; deflection) is noted where a scorer of the scoring team last touched the puck, not counted as a shot; or, when
; another team's player touched it last, the scoring team's last shot (within 3 seconds, in the same period) becomes
; the goal. Nothing is noted with the
; clock stopped, in a highlight or in a shootout. ScoutingReport (each game's start) empties the notes.
; With no such shot either (MV, 2026-12-15), the goal is noted, not counted as a shot, where the game's credited
; scorer (tmtouch1) is, or the puck.
;
; Not in this code, but part of the option (sneshacks.ts, SM_WINDOW): Pausemode_menu calls ChoosePauseMenu each
; time the pause menu comes back from an item (lists 0 and 5; the game-over list 1 does not), and its clamp
; (lda psfirst / clc / adc #5 / cmp pmenucount / bcc / dec psfirst) takes a window on the list's last five items one
; up, so the last item, Shot Map with the cursor still on it, came back under the box (MV, 2026-12-15). The option
; makes that adc #4: the window moves only when it would run past the list's end (list 5 turning into list 0).
; Entries (each a brl, called with jsl; 16-bit A, X and Y as the game has them there):
;   +$38 doshot's lda #sf2shot / tsb sflags (X the shooter's object); does that tsb and returns
;   +$3B ChkShotStat's lda #sf2shot / trb sflags; does that trb last, so its bne sees the Z it leaves
;   +$3E Goal's jsl ChkShotStat: calls it through T_CHK
;   +$41 a2touchpuck's lda #sf2shot / trb sflags (a2 the toucher's object); does that trb
;   +$44 ScoutingReport's lda #1 / sta.l matchupphotos
;   +$47 the menu item's show (SNES CPU, after SetupScreen): the screen until B, Y, A, X or Start
;
; The notes, at LOG: count, the shot not yet settled ($FFFF none), its shooter's object, gsp and clock at the last
; note, (spare), a mark 'SM', the goal flag; from LOG+16 4 bytes a shot: x on the screen (word), y (byte), and info:
; kind (bits 0-1: 0 missed, 1 save, 2 blocked, 3 goal) + visitors (bit 2) + period (bits 3-4, gsp 0-3) + not a
; shot the game counted (bit 5, a goal off a deflection). Then the last note's number and clock, and work words.
; Home shoots to the right.

arch 65816
lorom

if not(defined("SA1"))
	!SA1 = 0
endif
if !SA1
	!S = $6000		; the SA-1 builds' low variables
	!LOG = $405D00		; BW-RAM (Match Viewer: $40:46F4-$60FF never written by the game)
	!PHOTOS = $403474
else
	!S = $0000
	!LOG = $7EEA00
	!PHOTOS = $7E3474
endif

!GMODE = $15D4+!S		; bit $0010 a highlight
!GMCLOCK = $15D6+!S		; nonzero: the clock stopped
!SFLAGS = $15D8+!S		; bit $1000 sf2shot
!SHOOT = $1D81+!S		; shootoutmode
!GSP = $1630+!S
!CLOCK = $1632+!S		; seconds left in the period
!SHOTPL = $0D29+!S		; shotplayer (an object)
!LASTPL = $0CF3+!S		; lastplayer (a player number: the object / 2)
!XPOS = $0D55+!S
!YPOS = $0DB7+!S
!POSN = $0F43+!S		; position: 0 a goalie
!PFGOAL = $14C3+!S		; nonzero: shoots at the top goal (+y)
!PUCKY = $0DD3+!S
!TOUCH1 = $179A+!S		; tmtouch1: each team's last toucher (a roster number, $FFFF none)
!PNUM = $12A3+!S		; pnum: each object's roster number (low byte)
!PUCKOBJ = $001C		; the puck's object (Xpos+$1C, pucky = Ypos+$1C)
!HOME = $1C98+!S
!VIS = $1C9A+!S
!A2 = $91			; a2 on the direct page

!L_COUNT = 0
!L_PEND = 2
!L_SHOOTER = 4
!L_GSP = 6
!L_CLOCK = 8
!L_MARK = 12
!L_GOAL = 14
!L_SHOTS = 16
!MAXSHOTS = 184
!L_LAST = 752			; after the 184 shots
!L_LASTCLK = !L_LAST+2
!L_KIND = !L_LAST+4
!L_FLIP = !L_LAST+6
!L_T = !L_LAST+8
!L_T2 = !L_LAST+10
!MAGIC = $534D

!RX0 = 10			; the marks' centres: x 10-245, y 34-158
!RX1 = 245
!RY0 = 34
!RY1 = 158
!CX = 128			; the rink's centre
!CY = 96

; The screen's work RAM (bank $7F, Match Viewer: $7F:2780-$74FF is the stats pages' scratch).
!V = $7F2780
!COUNTS = !V+0			; 8 words: visitors' missed, saves, blocked, goals, then home's
!UNC = !V+16			; goals not counted as shots: visitors, home
!NEXT = !V+20
!VIEW = !V+22
!LASTV = !V+24
!PADS = !V+26
!LEFT = !V+28
!REC = !V+30
!INFO = !V+32
!KIND = !V+34
!SX = !V+36
!SY = !V+38
!PX = !V+40
!PY = !V+42
!PC = !V+44
!BITV = !V+46
!T = !V+48
!PIDX = !V+50
!NV = !V+52
!BLANKW = !V+54
!TB = !V+56
!TBK = !V+58
!TP = !V+60
!TL = !V+62
!END = !V+64
!MAPB = $7F2800			; BG1's map, 28 rows of 32 words
!TILEBUF = $7F3000		; the marks' tiles

; Params (filled by NOSE4Web)
!P_D1 = 0			; w d1's place on the direct page (new presses)
!P_TEAMS = 2			; l the team table
!P_FONT = 6			; w the font's first tile (the blank)
!P_DYN = 8			; w the first tile for the marks
!P_LAST = 10			; w the tile after the last one they may use
!P_TILES = 12			; w the rink's and the font's tiles (this bank)
!P_TEND = 14			; w their end
!P_MAP2 = 16			; w BG2's map: 28 rows of 32 words
!P_COLOURS = 18			; w 32 colours
!P_LEN = 20			; w the whole block's length
!P_MENU = 22			; w the menu's record (from the block's start)
!P_BODY = 24			; w puckbody's return address from its jsl a2touchpuck (.t2 + 3): a body stop

if not(defined("ORG"))
	!ORG = $808000
endif
org !ORG
T_WAIT:	jml $000000
T_PADS:	jml $000000
T_JOY:	jml $000000
T_BLACK:	jml $000000
T_ON:	jml $000000
T_CHK:	jml $000000
Params:	db 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
	brl Shot
	brl Count
	brl GoalHook
	brl Touch
	brl Start
	brl ShowMap

; ------------------------------------------------------------------------------------------- noting
Start:
	lda.w #$0000
	sta.l !LOG+!L_COUNT
	sta.l !LOG+!L_GOAL
	dec a
	sta.l !LOG+!L_PEND
	sta.l !LOG+!L_LAST
	lda.w #!MAGIC
	sta.l !LOG+!L_MARK
	lda.w #$0001
	sta.l !PHOTOS
	rtl

Shot:
	phx
	phy
	txy
	lda.w #$0000			; missed
	jsr Add
	sta.l !LOG+!L_PEND
	txa
	sta.l !LOG+!L_SHOOTER
	ply
	plx
	lda.w #$1000
	tsb.w !SFLAGS
	rtl

Count:
	lda.w !SFLAGS
	and.w #$1000
	beq .out
	lda.w !GMCLOCK			; the game counts the shot only with the clock running
	bne .out
	phx
	phy
	lda.w #$0001			; a save, or with the goal flag a goal
	sta.l !LOG+!L_KIND
	lda.l !LOG+!L_GOAL
	beq +
	lda.w #$0003
	sta.l !LOG+!L_KIND
+
	lda.l !LOG+!L_MARK		; notes not this code's: Add starts them
	cmp.w #!MAGIC
	bne .new
	lda.l !LOG+!L_PEND
	bmi .new
	lda.w !SHOTPL
	cmp.l !LOG+!L_SHOOTER
	bne .new
	lda.l !LOG+!L_PEND
	tax
	lda.l !LOG+!L_KIND
	jsr SetKind
	bra .done
.new
	ldx.w !SHOTPL
	cpx.w #$0018
	bcs .done
	txy
	lda.l !LOG+!L_KIND
	jsr Add
.done
	lda.w #$FFFF
	sta.l !LOG+!L_PEND
	ply
	plx
.out
	lda.w #$1000
	trb.w !SFLAGS
	rtl

GoalHook:
	lda.w !SFLAGS
	and.w #$1000
	bne .shot
	lda.w !GMCLOCK
	bne .shot
	lda.w !GMODE			; not in a highlight or a shootout
	and.w #$0010
	bne .shot
	lda.w !SHOOT
	and.w #$00FF
	bne .shot
	phx
	phy
	jsr Deflected
	ply
	plx
.shot
	lda.w #$0001
	sta.l !LOG+!L_GOAL
	jsl T_CHK
	lda.w #$0000
	sta.l !LOG+!L_GOAL
	rtl

; A goal with no shot pending: the last toucher's, if they are of the scoring team (a goal the game does not count as
; a shot); else the scoring team's last note, within 3 seconds, becomes the goal; else (MV, 2026-12-15: a visitors'
; goal last touched by the home goalie, their last note 2:08 before, was not noted) a goal not counted as a shot for
; the scoring team where the scorer the game credits is (its tmtouch1, a roster number, found by pnum among the
; team's objects), or where the puck is if none of them is that player.
Deflected:
	lda.w !LASTPL
	asl a
	tax
	cpx.w #$0018
	bcs .last
	jsr Scorers			; A: 0 home score, 4 visitors
	sta.l !LOG+!L_T
	cpx.w #$000C
	lda.w #$0000
	bcc +
	lda.w #$0004
+
	cmp.l !LOG+!L_T
	bne .last
	txy
	lda.w #$0023			; a goal, not counted as a shot
	jmp Add
.last
	lda.l !LOG+!L_MARK
	cmp.w #!MAGIC
	bne .none
	lda.l !LOG+!L_LAST
	bmi .none
	cmp.l !LOG+!L_COUNT
	bcs .none
	lda.w !GSP			; the same period (Add keeps the last note's in L_GSP)
	cmp.l !LOG+!L_GSP
	bne .none
	lda.l !LOG+!L_LASTCLK
	sec
	sbc.w !CLOCK
	cmp.w #$0004
	bcs .none
	lda.l !LOG+!L_LAST
	asl a
	asl a
	tax
	lda.l !LOG+!L_SHOTS+3,x
	and.w #$0003
	cmp.w #$0003
	beq .none			; already a goal (an earlier one)
	jsr Scorers
	sta.l !LOG+!L_T
	lda.l !LOG+!L_SHOTS+3,x
	and.w #$0004
	cmp.l !LOG+!L_T
	bne .none
	lda.l !LOG+!L_SHOTS+3,x
	and.w #$0003
	cmp.w #$0001
	beq .save
	lda.l !LOG+!L_SHOTS+3,x		; missed or blocked: a goal the game did not count as a shot
	ora.w #$0023
	bra .set
.save
	lda.l !LOG+!L_SHOTS+3,x
	ora.w #$0003
.set
	sep #$20
	sta.l !LOG+!L_SHOTS+3,x
	rep #$20
	rts
.none					; the scorer's place, or the puck's
	jsr Scorers
	sta.l !LOG+!L_T
	lsr a				; 0 home, 2 visitors: their tmtouch1
	tax
	lda.w !TOUCH1,x
	and.w #$00FF
	sta.l !LOG+!L_T2
	ldy.w #$0000			; the team's objects: home 0-$0A, visitors $0C-$16
	lda.l !LOG+!L_T
	beq +
	ldy.w #$000C
+
	tya
	clc
	adc.w #$000C
	sta.l !LOG+!L_T
-
	lda.w !PNUM,y
	and.w #$00FF
	cmp.l !LOG+!L_T2
	beq .at
	iny
	iny
	tya
	cmp.l !LOG+!L_T
	bcc -
	sec				; none: the puck, for the team's first object
	sbc.w #$000C
	tay
	ldx.w #!PUCKOBJ
	bra .add
.at
	tyx
.add
	lda.w #$0023
	jmp Add

; The scoring team: the one shooting at the end the puck is in (pucky >= 0 the top). A: 0 home, 4 visitors.
Scorers:
	lda.w !PFGOAL			; object 0, home's
	beq .bottom
	lda.w !PUCKY
	bmi .vis
	bra .home
.bottom
	lda.w !PUCKY
	bmi .home
.vis
	lda.w #$0004
	rts
.home
	lda.w #$0000
	rts

Touch:
	lda.w !SFLAGS
	and.w #$1000
	beq .out
	lda.w !GMCLOCK
	bne .out
	lda.w !GMODE
	and.w #$0010
	bne .out
	phx
	phy
	lda.l !LOG+!L_MARK
	cmp.w #!MAGIC
	bne .done
	lda.l !LOG+!L_PEND
	bmi .done
	ldy.b !A2
	cpy.w #$0018
	bcs .clear
	lda.l !LOG+!L_SHOOTER
	cmp.w #$000C
	lda.w #$0000
	bcc +
	lda.w #$0001
+
	sta.l !LOG+!L_T
	cpy.w #$000C
	lda.w #$0000
	bcc +
	lda.w #$0001
+
	cmp.l !LOG+!L_T
	beq .clear			; a teammate: it stays missed
	lda.w !POSN,y
	beq .clear			; their goalie: missed too (ChkShotStat never counts this shot)
	lda $08,s			; a2touchpuck's caller (past Y, X and this jsl; a2touchpuck pushes nothing before)
	cmp.l Params+!P_BODY
	bne .clear			; not puckbody's: a stick or a catch, missed
	lda.l !LOG+!L_PEND
	tax
	lda.w #$0002			; the body of a skater of the other team: blocked
	jsr SetKind
.clear
	lda.w #$FFFF
	sta.l !LOG+!L_PEND
.done
	ply
	plx
.out
	lda.w #$1000
	trb.w !SFLAGS
	rtl

; Shot X's kind becomes A (0-3); the last note's kind is kept for deflections.
SetKind:
	cpx.w #!MAXSHOTS
	bcs .out
	sta.l !LOG+!L_T
	txa
	asl a
	asl a
	tax
	lda.l !LOG+!L_SHOTS+3,x
	and.w #$00FC
	ora.l !LOG+!L_T
	sep #$20
	sta.l !LOG+!L_SHOTS+3,x
	rep #$20
.out
	rts

; A note of kind A (bits 0-1, and bit 5) where object X is (a player, or the puck), for the team of object Y (its
; side, and its pfgoal for the way it shoots). A = its number, $FFFF if none. Keeps X and Y.
Add:
	sta.l !LOG+!L_KIND
	phx
	phy
	lda.w !GMCLOCK
	beq +
	jmp .no
+
	lda.w !GMODE
	and.w #$0010
	beq +
	jmp .no
+
	lda.w !SHOOT
	and.w #$00FF
	beq +
	jmp .no
+
	lda.l !LOG+!L_MARK
	cmp.w #!MAGIC
	bne .fresh
	lda.l !LOG+!L_COUNT
	beq .fresh
	cmp.w #!MAXSHOTS+1
	bcs .fresh
	lda.w !GSP
	cmp.l !LOG+!L_GSP
	bcc .fresh			; an earlier period: a new game
	bne .keep
	lda.w !GSP
	bne .keep
	lda.w !CLOCK
	cmp.l !LOG+!L_CLOCK
	bcc .keep
	beq .keep
.fresh					; the first period with more time left: a new game
	lda.w #$0000
	sta.l !LOG+!L_COUNT
	dec a
	sta.l !LOG+!L_PEND
	sta.l !LOG+!L_LAST
	lda.w #!MAGIC
	sta.l !LOG+!L_MARK
.keep
	lda.w !GSP
	sta.l !LOG+!L_GSP
	lda.w !CLOCK
	sta.l !LOG+!L_CLOCK
	lda.l !LOG+!L_COUNT
	cmp.w #!MAXSHOTS
	bcc +
	jmp .no
+
	sta.l !LOG+!L_LAST
	inc a
	sta.l !LOG+!L_COUNT
	lda.w !CLOCK
	sta.l !LOG+!L_LASTCLK
	lda.w !GSP			; the period, 3 at most
	cmp.w #$0003
	bcc +
	lda.w #$0003
+
	asl a
	asl a
	asl a
	ora.l !LOG+!L_KIND
	cpy.w #$000C
	bcc +
	ora.w #$0004			; visitors
+
	sta.l !LOG+!L_KIND
	lda.w !PFGOAL,y			; flip both: shooting at the bottom goal, then again for visitors
	beq +
	lda.w #$0000
	bra ++
+
	lda.w #$0001
++
	cpy.w #$000C
	bcc +
	eor.w #$0001
+
	sta.l !LOG+!L_FLIP
	lda.w !YPOS,x			; across the screen: y * 3 / 8
	jsr Flip
	sta.l !LOG+!L_T
	asl a
	clc
	adc.l !LOG+!L_T
	jsr Asr
	jsr Asr
	jsr Asr
	clc
	adc.w #!CX
	cmp.w #!RX0
	bpl +
	lda.w #!RX0
+
	cmp.w #!RX1
	bmi +
	lda.w #!RX1
+
	pha
	lda.w !XPOS,x			; down: x * 7 / 16
	jsr Flip
	sta.l !LOG+!L_T
	asl a
	asl a
	asl a
	sec
	sbc.l !LOG+!L_T
	jsr Asr
	jsr Asr
	jsr Asr
	jsr Asr
	clc
	adc.w #!CY
	cmp.w #!RY0
	bpl +
	lda.w #!RY0
+
	cmp.w #!RY1
	bmi +
	lda.w #!RY1
+
	sta.l !LOG+!L_T
	lda.l !LOG+!L_LAST
	asl a
	asl a
	tax
	pla
	sta.l !LOG+!L_SHOTS,x
	sep #$20
	lda.l !LOG+!L_T
	sta.l !LOG+!L_SHOTS+2,x
	lda.l !LOG+!L_KIND
	sta.l !LOG+!L_SHOTS+3,x
	rep #$20
	lda.l !LOG+!L_LAST
	ply
	plx
	rts
.no
	lda.w #$FFFF
	ply
	plx
	rts

Flip:
	pha
	lda.l !LOG+!L_FLIP
	beq +
	pla
	eor.w #$FFFF
	inc a
	rts
+
	pla
	rts

Asr:
	cmp.w #$8000
	ror a
	rts

; ------------------------------------------------------------------------------------------- the screen
ShowMap:
	php
	rep #$30
	phb
	jsl T_BLACK
	rep #$30
	phk
	plb
	jsr Setup
	lda.w #$0000
	sta.l !VIEW
	jsr DrawView
	jsl T_ON
.wait
	jsl T_WAIT
	jsl T_PADS
	jsl T_JOY
	rep #$30
	phk
	plb
	tdc
	clc
	adc.l Params+!P_D1
	tax
	lda.l $000000,x
	bit.w #$D0C0			; B, Y, Start, A, X: back
	bne .leave
	bit.w #$0300			; left or right
	beq .wait
	sta.l !PADS
	jsr Views
	sta.l !LASTV
	lda.l !PADS
	bit.w #$0200			; left
	beq .right
	lda.l !VIEW
	dec a
	bpl .set
	lda.l !LASTV
	bra .set
.right
	lda.l !VIEW
	inc a
	cmp.l !LASTV
	beq .set
	bcc .set
	lda.w #$0000
.set
	sta.l !VIEW
	jsl T_BLACK
	rep #$30
	phk
	plb
	jsr DrawView
	jsl T_ON
	bra .wait
.leave
	plb
	plp
	rtl

; Mode 1: BG2 the rink (its map at $400 words), BG1 the marks and the words (at 0), both their characters at $2000.
Setup:
	sep #$20
	lda.b #$80
	sta.l $002115
	lda.b #$01
	sta.l $002105
	lda.b #$03
	sta.l $00212C
	lda.b #$00
	sta.l $002107
	sta.l $00212D
	sta.l $00212E
	sta.l $00212F
	sta.l $002123
	sta.l $002124
	sta.l $002125
	sta.l $002130
	sta.l $002131
	sta.l $002106
	sta.l $002133
	sta.l $00210D
	sta.l $00210D
	sta.l $00210F
	sta.l $00210F
	lda.b #$FF
	sta.l $00210E
	sta.l $002110
	lda.b #$00
	sta.l $00210E
	sta.l $002110
	lda.b #$04
	sta.l $002108
	lda.b #$22
	sta.l $00210B
	lda.b #$00
	sta.l $002121
	rep #$20
	ldx.w Params+!P_COLOURS
	ldy.w #32
-
	lda.w $0000,x
	sep #$20
	sta.l $002122
	xba
	sta.l $002122
	rep #$20
	inx
	inx
	dey
	bne -
	lda.w #$2000
	sta.l $002116
	ldx.w Params+!P_TILES
-
	lda.w $0000,x
	sta.l $002118
	inx
	inx
	cpx.w Params+!P_TEND
	bne -
	lda.w #$0400
	sta.l $002116
	ldx.w Params+!P_MAP2
	ldy.w #28*32
-
	lda.w $0000,x
	sta.l $002118
	inx
	inx
	dey
	bne -
	lda.w Params+!P_FONT
	ora.w #$0400
	sta.l !BLANKW
	rts

; A = the notes there are (0 if they are not this code's).
Shots:
	lda.l !LOG+!L_MARK
	cmp.w #!MAGIC
	bne .none
	lda.l !LOG+!L_COUNT
	cmp.w #!MAXSHOTS+1
	bcs .none
	rts
.none
	lda.w #$0000
	rts

; A = the last view: the periods played (3 at most), or a later one a note has; 4 with an overtime note.
Views:
	lda.l $000000+!GSP
	cmp.w #$0003
	bcc +
	lda.w #$0003
+
	sta.l !T
	jsr Shots
	sta.l !LEFT
	ldx.w #$0000
.loop
	lda.l !LEFT
	beq .out
	dec a
	sta.l !LEFT
	lda.l !LOG+!L_SHOTS+3,x
	lsr a
	lsr a
	lsr a
	and.w #$0003
	inc a
	cmp.l !T
	bcc +
	sta.l !T
+
	inx
	inx
	inx
	inx
	bra .loop
.out
	lda.l !T
	rts

; The marks, the counts and the words for view VIEW (0 all, 1-4 a period), into the work RAM, then to VRAM.
DrawView:
	lda.l !BLANKW
	ldx.w #$0000
-
	sta.l !MAPB,x
	inx
	inx
	cpx.w #28*64
	bne -
	lda.w #$0000
	ldx.w #$0000
-
	sta.l !COUNTS,x
	inx
	inx
	cpx.w #20
	bne -
	lda.w Params+!P_DYN
	sta.l !NEXT
	jsr Shots
	sta.l !LEFT
	lda.w #$0000
	sta.l !REC
.shot
	lda.l !LEFT
	bne +
	jmp .key
+
	dec a
	sta.l !LEFT
	lda.l !REC
	tax
	lda.l !LOG+!L_SHOTS+3,x
	and.w #$00FF
	sta.l !INFO
	lda.l !VIEW
	beq .all
	dec a
	sta.l !T
	lda.l !INFO
	lsr a
	lsr a
	lsr a
	and.w #$0003
	cmp.l !T
	bne .skip
.all
	lda.l !INFO			; count it: visitors first
	and.w #$0007
	eor.w #$0004
	asl a
	tax
	lda.l !COUNTS,x
	inc a
	sta.l !COUNTS,x
	lda.l !INFO
	and.w #$0020
	beq +
	lda.l !INFO
	and.w #$0004
	eor.w #$0004
	lsr a
	tax
	lda.l !UNC,x
	inc a
	sta.l !UNC,x
+
	lda.l !REC
	tax
	lda.l !LOG+!L_SHOTS,x
	sta.l !SX
	lda.l !LOG+!L_SHOTS+2,x
	and.w #$00FF
	sta.l !SY
	lda.l !INFO
	and.w #$0003
	sta.l !KIND
	jsr Mark
.skip
	lda.l !REC
	clc
	adc.w #$0004
	sta.l !REC
	jmp .shot
.key					; the key: a mark of each kind before its word
	ldy.w #Key
.k
	lda.w $0000,y
	bmi .words
	sta.l !KIND
	lda.w $0002,y
	sta.l !SX
	lda.w $0004,y
	sta.l !SY
	phy
	jsr Mark
	ply
	tya
	clc
	adc.w #$0006
	tay
	bra .k
.words
	ldy.w #Words
.w
	lda.w $0000,y
	bmi .view
	sta.l !PIDX
	iny
	iny
	tyx
	jsr Print
	txy
	bra .w
.view
	lda.l !VIEW
	asl a
	tax
	lda.w ViewNames,x
	tax
	lda.w #(1*32+20)*2
	sta.l !PIDX
	jsr Print
	; The teams: visitors on the left, home on the right, above the rink and before their counts.
	lda.w #(3*32+1)*2
	sta.l !PIDX
	lda.l $000000+!VIS
	jsr Team
	lda.w #(22*32+1)*2
	sta.l !PIDX
	lda.l $000000+!VIS
	jsr Team
	lda.w #(3*32+27)*2
	sta.l !PIDX
	lda.l $000000+!HOME
	jsr Team
	lda.w #(23*32+1)*2
	sta.l !PIDX
	lda.l $000000+!HOME
	jsr Team
	ldx.w #$0000
	ldy.w #22*64
	jsr CountRow
	ldx.w #$0008
	ldy.w #23*64
	jsr CountRow
	; To VRAM: BG1's map, then the marks' tiles.
	lda.w #$0000
	sta.l $002116
	ldx.w #$0000
-
	lda.l !MAPB,x
	sta.l $002118
	inx
	inx
	cpx.w #28*64
	bne -
	lda.w Params+!P_DYN
	asl a
	asl a
	asl a
	asl a
	clc
	adc.w #$2000
	sta.l $002116
	lda.l !NEXT
	sec
	sbc.w Params+!P_DYN
	asl a
	asl a
	asl a
	asl a
	asl a
	sta.l !END
	ldx.w #$0000
-
	txa
	cmp.l !END
	beq +
	lda.l !TILEBUF,x
	sta.l $002118
	inx
	inx
	bra -
+
	rts

; A team's counts (X: its first in COUNTS) on the row at map offset Y: goals, saves, missed, blocked, shots on goal.
CountRow:
	tya
	clc
	adc.w #9*2
	sta.l !PIDX
	lda.l !COUNTS+6,x
	jsr Number
	tya
	clc
	adc.w #14*2
	sta.l !PIDX
	lda.l !COUNTS+2,x
	jsr Number
	tya
	clc
	adc.w #19*2
	sta.l !PIDX
	lda.l !COUNTS,x
	jsr Number
	tya
	clc
	adc.w #25*2
	sta.l !PIDX
	lda.l !COUNTS+4,x
	jsr Number
	tya
	clc
	adc.w #31*2
	sta.l !PIDX
	lda.l !COUNTS+2,x		; shots on goal: saves and goals, less the goals the game did not count as shots
	clc
	adc.l !COUNTS+6,x
	sta.l !NV
	txa
	lsr a
	lsr a
	tax
	lda.l !NV
	sec
	sbc.l !UNC,x
	jmp Number

; Number A (0-999), its last digit at map offset PIDX (going left). Keeps X and Y.
Number:
	phx
	phy
	sta.l !NV
.digit
	lda.l !NV
	ldy.w #$0000
-
	cmp.w #10
	bcc +
	sbc.w #10
	iny
	bra -
+
	clc
	adc.w #1
	adc.w Params+!P_FONT
	ora.w #$0400
	pha
	lda.l !PIDX
	tax
	pla
	sta.l !MAPB,x
	dex
	dex
	txa
	sta.l !PIDX
	tya
	sta.l !NV
	bne .digit
	ply
	plx
	rts

; Text X (this bank, ending with 0) at map offset PIDX; X is left after its 0.
Print:
	lda.w $0000,x
	inx
	and.w #$00FF
	beq .out
	jsr PutChar
	bra Print
.out
	rts

; Character A at map offset PIDX, then the next. Keeps X and Y.
PutChar:
	phx
	cmp.w #'a'
	bcc +
	cmp.w #'z'+1
	bcs +
	sec
	sbc.w #32
+
	sec
	sbc.w #32
	bmi .blank
	cmp.w #64
	bcs .blank
	tax
	lda.w Ascii,x
	and.w #$00FF
	bra .have
.blank
	lda.w #$0000
.have
	clc
	adc.w Params+!P_FONT
	ora.w #$0400
	pha
	lda.l !PIDX
	tax
	pla
	sta.l !MAPB,x
	inx
	inx
	txa
	sta.l !PIDX
	plx
	rts

; Team A's initials (the second of its names) at map offset PIDX, 4 at most.
Team:
	asl a
	asl a
	clc
	adc.w Params+!P_TEAMS
	tay
	lda.w Params+!P_TEAMS+2
	and.w #$00FF
	tax
	jsr ReadW			; the team's block
	sta.l !TB
	iny
	iny
	jsr ReadW
	and.w #$00FF
	sta.l !TBK
	tax
	lda.l !TB
	clc
	adc.w #$0004
	tay
	jsr ReadW			; its names
	clc
	adc.l !TB
	sta.l !TP
	tay
	jsr ReadW			; past the location
	clc
	adc.l !TP
	sta.l !TP
	tay
	jsr ReadW			; the initials' length
	sec
	sbc.w #$0002
	bmi .out
	cmp.w #$0005
	bcc +
	lda.w #$0004
+
	sta.l !TL
.char
	lda.l !TL
	beq .out
	dec a
	sta.l !TL
	lda.l !TP
	inc a
	sta.l !TP
	inc a
	tay
	lda.l !TBK
	tax
	jsr ReadW
	and.w #$00FF
	jsr PutChar
	bra .char
.out
	rts

; A = the word at X:Y (X the bank).
ReadW:
	phb
	sep #$20
	txa
	pha
	plb
	rep #$20
	lda.w $0000,y
	plb
	rts

; Mark KIND at SX, SY: its pixels from Shapes.
Mark:
	lda.l !KIND
	asl a
	tax
	lda.w Shapes,x
	tay
.pixel
	lda.w $0000,y
	and.w #$00FF
	cmp.w #$0080
	beq .out
	cmp.w #$0080
	bcc +
	ora.w #$FF00
+
	clc
	adc.l !SX
	sta.l !PX
	lda.w $0001,y
	and.w #$00FF
	cmp.w #$0080
	bcc +
	ora.w #$FF00
+
	clc
	adc.l !SY
	sta.l !PY
	lda.w $0002,y
	and.w #$00FF
	sta.l !PC
	phy
	jsr Pixel
	ply
	iny
	iny
	iny
	bra .pixel
.out
	rts

; Colour PC of BG1's palette 1 at PX, PY, in the cell's own tile (made, blank, at the first pixel in it).
Pixel:
	lda.l !PX
	cmp.w #256
	bcc +
	rts
+
	lda.l !PY
	cmp.w #224
	bcc +
	rts
+
	and.w #$00F8
	asl a
	asl a
	asl a
	sta.l !T
	lda.l !PX
	lsr a
	lsr a
	and.w #$00FE
	clc
	adc.l !T
	tax
	lda.l !MAPB,x
	cmp.l !BLANKW
	bne .have
	lda.l !NEXT			; a new tile
	cmp.w Params+!P_LAST
	bcc +
	rts				; no tiles left
+
	pha
	inc a
	sta.l !NEXT
	pla
	ora.w #$0400
	sta.l !MAPB,x
	and.w #$03FF
	sec
	sbc.w Params+!P_DYN
	asl a
	asl a
	asl a
	asl a
	asl a
	tax
	ldy.w #16
	lda.w #$0000
-
	sta.l !TILEBUF,x
	inx
	inx
	dey
	bne -
	bra .draw
.have
	and.w #$03FF
	cmp.w Params+!P_DYN
	bcs .draw
	rts				; a word's tile
.draw
	lda.l !PY			; the tile's row
	lsr a
	lsr a
	lsr a
	asl a
	asl a
	asl a
	asl a
	asl a
	asl a
	sta.l !T
	lda.l !PX
	lsr a
	lsr a
	and.w #$00FE
	clc
	adc.l !T
	tax
	lda.l !MAPB,x
	and.w #$03FF
	sec
	sbc.w Params+!P_DYN
	asl a
	asl a
	asl a
	asl a
	asl a
	sta.l !T
	lda.l !PY
	and.w #$0007
	asl a
	clc
	adc.l !T
	tax
	lda.l !PX
	and.w #$0007
	tay
	sep #$20
	lda.w Bits,y
	sta.l !BITV
	lda.l !PC
	lsr a
	jsr Plane
	inx
	jsr Plane
	inx
	inx
	inx
	inx
	inx
	inx
	inx
	inx
	inx
	inx
	inx
	inx
	inx
	inx
	inx
	jsr Plane
	inx
	jsr Plane
	rep #$20
	rts

; (8-bit A) carry: set the bit in byte X of the tiles, else clear it; A shifted on.
Plane:
	pha
	bcc .clear
	lda.l !TILEBUF,x
	ora.l !BITV
	sta.l !TILEBUF,x
	pla
	lsr a
	rts
.clear
	lda.l !BITV
	eor.b #$FF
	and.l !TILEBUF,x
	sta.l !TILEBUF,x
	pla
	lsr a
	rts

; ------------------------------------------------------------------------------------------- data
Bits:
	db $80,$40,$20,$10,$08,$04,$02,$01

; The font's tile for each character from 32 to 95 (0, the blank, for those it does not have): shotmap.ts asciiTable.
Ascii:
	db 0,0,0,0,0,0,43,44,0,0,0,0,0,41,42,39
	db 1,2,3,4,5,6,7,8,9,10,40,0,37,0,38,0
	db 0,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25
	db 26,27,28,29,30,31,32,33,34,35,36,0,0,0,0,0

; Marks: x, y, colour (BG1's palette 1) bytes, $80 ends. 0 missed (a cross), 1 save (a square), 2 blocked (a ring), 3 goal.
Shapes:
	dw Missed,Save,Blocked,Goal
Missed:
	db -1,-1,3, 1,-1,3, 0,0,3, -1,1,3, 1,1,3, $80
Save:
	db -1,-1,2, 0,-1,2, 1,-1,2, -1,0,2, 0,0,2, 1,0,2, -1,1,2, 0,1,2, 1,1,2, $80
Blocked:
	db -1,-1,4, 0,-1,4, 1,-1,4, -1,0,4, 1,0,4, -1,1,4, 0,1,4, 1,1,4, $80
Goal:
	db -1,-2,1, 0,-2,1, 1,-2,1
	db -2,-1,1, -1,-1,1, 0,-1,1, 1,-1,1, 2,-1,1
	db -2,0,1, -1,0,1, 0,0,1, 1,0,1, 2,0,1
	db -2,1,1, -1,1,1, 0,1,1, 1,1,1, 2,1,1
	db -1,2,1, 0,2,1, 1,2,1, $80

; The key's marks: kind, x, y (row 21, before each word); -1 ends.
Key:
	dw 3,5*8+3,21*8+3, 1,10*8+3,21*8+3, 0,15*8+3,21*8+3, 2,20*8+3,21*8+3, -1

; Words: map offset, text; -1 ends.
Words:
	dw (1*32+1)*2
	db "SHOT MAP",0
	dw (21*32+6)*2
	db "GOAL",0
	dw (21*32+11)*2
	db "SAVE",0
	dw (21*32+16)*2
	db "MISS",0
	dw (21*32+21)*2
	db "BLOCK",0
	dw (21*32+27)*2
	db "SHOTS",0
	dw (25*32+1)*2
	db "< > PERIOD",0
	dw (25*32+23)*2
	db "A B BACK",0
	dw -1

ViewNames:
	dw .all,.p1,.p2,.p3,.ot
.all	db "ALL PERIODS",0
.p1	db " 1ST PERIOD",0
.p2	db " 2ND PERIOD",0
.p3	db " 3RD PERIOD",0
.ot	db "   OVERTIME",0
Tables:
