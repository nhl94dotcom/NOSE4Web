; NOSE4Web's "NLC in Edit Lines" for NHL 94 Genesis. The source of NLC_EDIT_CODE in src/core/hacks.ts.
; Assembled with SNASM68k (assembler/Assembler.exe in the abdulahmad NHL94Genesis repository):
;   Assembler.exe /p /o l. /o op- /o os- /o ow- nlclines68k.asm,nlclines68k.bin
; With line changes On the game copies a team's lines 2-8 to tmlines, 7 lines of 8 bytes, and leaves NLC, line 1, in the
; ROM. This keeps a copy of NLC for each team, which the game's Edit Lines shows as an eighth line, to the left of PP1
; and PP2, and which plays where NOSE4Web's "The NLC line when no line is chosen" puts NLC on.
; a2 is the team's structure wherever these are called.

OptLine		equ	$FFFFD058		;0 = line changes On
TestList	equ	$FFFFD5B8		;the line editor's cursor: line * 8 + place
redrawicons	equ	$FFFFC012
tmstruct	equ	$C6CE			;the home team's
tmdata		equ	$1E
LineSets	equ	6
tmlines		equ	$16A
lipslots	equ	4			;LineIconPosTable: x, y, places - 1
FirstPlace	equ	$82F2			;the cursor's first place, LineEditor's move.w #1 (a ROM for fewer skaters has another)
LineIconPosTable equ	$879E
clearTeamStats	equ	$17102
nlclines	equ	$FFFFF840		;our RAM: 8 bytes a team, home first
NLC		equ	7*8			;NLC's places are after the seven lines'

; Get: a1 = the team's NLC line. NOSE4Web's reads of it in the ROM jump here. RAM only with line changes On.
get
		tst.w	(OptLine).w
		bne.s	.rom
		lea	(nlclines).w,a1
		cmpa.w	#tmstruct,a2
		beq.s	.home
		addq.w	#8,a1
.home
		rts
.rom
		movea.l	tmdata(a2),a1
		adda.w	LineSets(a1),a1
		rts

; Copy: jsr from CopyTeamLines' moveq #$D,d0 / movea.l tmdata(a2),a0 ($171F4), line changes On: the game's start and Edit
; Lines' Set Original lines. (a1 is loaded after it.)
copy
		movea.l	tmdata(a2),a0
		adda.w	LineSets(a0),a0
		lea	(nlclines).w,a1
		cmpa.w	#tmstruct,a2
		beq.s	.home
		addq.w	#8,a1
.home
		move.l	(a0)+,(a1)+
		move.l	(a0)+,(a1)+
		moveq	#$D,d0
		movea.l	tmdata(a2),a0
		rts

; Cursor: jsr from LineEditorMenu's lea LineCursorTable / move.b 8(a0,d0.w),(TestList+1).w ($837E). d0 = the cursor plus
; the button's 1, -1, 8 or -8. The lines are laid out Sc1 Sc2 Chk / NLC PP1 PP2 / PK1 PK2.
cursor
		movem.l	d1-d4/a0-a1,-(sp)
		move.w	(TestList).w,d4
		sub.w	d4,d0			;the button's step
		move.w	d4,d1
		andi.w	#$FFF8,d1		;this line's first byte
		move.w	d4,d3
		andi.w	#7,d3			;the place in it
		move.w	d1,d2
		lsr.w	#1,d2			;4 bytes a line
		lea	moves(pc),a0
		adda.w	d2,a0
		cmpi.w	#1,d0
		beq.s	.down
		cmpi.w	#-1,d0
		beq.s	.up
		addq.w	#2,a0			;left
		tst.w	d0
		bmi.s	.line
		addq.w	#1,a0			;right
		bra.s	.line
.up
		cmp.w	(FirstPlace).l,d3
		ble.s	.above
		subq.w	#1,d4
		bra.s	.set
.above
		moveq	#7,d3			;the last place of the line above
		bra.s	.line
.down
		move.w	d1,d0
		bsr.s	last
		cmp.w	d2,d3
		bge.s	.below
		addq.w	#1,d4
		bra.s	.set
.below
		addq.w	#1,a0
		move.w	(FirstPlace).l,d3	;the first place of the line below
.line
		moveq	#0,d0
		move.b	(a0),d0			;the line to go to
		cmp.w	d1,d0
		beq.s	.done			;none that way
		bsr.s	last
		cmp.w	d2,d3
		ble.s	.fits
		move.w	d2,d3
.fits
		move.w	d0,d4
		add.w	d3,d4
.set
		move.w	d4,(TestList).w
.done
		movem.l	(sp)+,d1-d4/a0-a1
		rts

; d0 = a line's first byte: d2 = its last place.
last
		move.w	d0,d2
		lsr.w	#3,d2
		cmpi.w	#7,d2
		bne.s	.own
		moveq	#0,d2			;NLC has as many as Sc1
.own
		mulu.w	#6,d2
		lea	(LineIconPosTable+lipslots).l,a1
		move.w	0(a1,d2.w),d2
		add.w	(FirstPlace).l,d2
		rts

moves						;where up, down, left and right go from each line
		dc.b	$00,$38,$00,$08		;Sc1
		dc.b	$08,$18,$00,$10		;Sc2
		dc.b	$10,$20,$08,$38		;Chk
		dc.b	$08,$28,$38,$20		;PP1
		dc.b	$10,$30,$18,$28		;PP2
		dc.b	$18,$28,$20,$30		;PK1
		dc.b	$20,$30,$28,$30		;PK2
		dc.b	$00,$28,$10,$18		;NLC

; Drawn: jsr from DrawLineIcons' move.b (a0),d0 / cmp.b (redrawicons).w,d0 ($857E): the lines drawn with the cursor's.
; PP1's and PP2's bytes in LineIconGroups are $98 now: NLC, PP2 and PP1.
drawn
		move.b	(a0),d0
		cmpi.w	#NLC,(TestList).w
		blt.s	.table
		moveq	#$FFFFFF98,d0		;the table ends before NLC
.table
		cmp.b	(redrawicons).w,d0
		rts

; Place: jsr from DrawLineIcon's lea LineIconPosTable,a0 / adda.w d0,a0 ($85F2): NLC (d5 = 7) goes where Sc1 does.
place
		lea	(LineIconPosTable).l,a0
		cmpi.w	#7,d5
		beq.s	.nlc
		adda.w	d0,a0
.nlc
		rts

; Players: jsr from DrawLineIcon's move.w lipslots(a0),d3 / lea tmlines(a2),a3 ($863E).
players
		move.w	lipslots(a0),d3
		lea	tmlines(a2),a3
		cmpi.w	#7,d5
		bne.s	.own
		lea	(nlclines-NLC).w,a3
		cmpa.w	#tmstruct,a2
		beq.s	.own
		addq.w	#8,a3
.own
		rts

; Slot: jsr from SetLineSlot's lea tmlines(a2),a0 / move.w d2,d1 ($889C): d2 = the place to put the player in.
slot
		lea	tmlines(a2),a0
		move.w	d2,d1
		cmpi.w	#NLC,d2
		blt.s	.own
		lea	(nlclines-NLC).w,a0
		cmpa.w	#tmstruct,a2
		beq.s	.own
		addq.w	#8,a0
.own
		rts

; Copy, line changes Off or Auto: jsr from CopyTeamLines' movea.l tmdata(a2),a0 / adda.w LineSets(a0),a0 ($171D6).
; SetupStart turns Auto into On before a game's lines are copied, so a game comes here with Off only. (d0 and a1 are
; loaded after it.)
copyoff
		bsr.w	copy
		adda.w	LineSets(a0),a0
		rts

; Highlight: jsr from StartHL2's jsr clearTeamStats ($135D2), which sets up the teams of another game's highlight, lines
; and all. The game keeps its own teams' lines and puts them back after it, so NLC stays as it is.
highlight
		move.l	(nlclines).w,-(sp)
		move.l	(nlclines+4).w,-(sp)
		move.l	(nlclines+8).w,-(sp)
		move.l	(nlclines+12).w,-(sp)
		jsr	(clearTeamStats).l
		move.l	(sp)+,(nlclines+12).w
		move.l	(sp)+,(nlclines+8).w
		move.l	(sp)+,(nlclines+4).w
		move.l	(sp)+,(nlclines).w
		rts
