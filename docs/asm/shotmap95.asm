; NOSE4Web's shot map for NHL '95 Genesis: shotmap68k.asm (NHL 94) at NHL '95's places. Position independent;
; NOSE4Web fills Params. Assembled with SNASM68k (assembler/Assembler.exe in the abdulahmad NHL94Genesis repository):
;   Assembler.exe /p /o l. /o op- /o os- /o ow- shotmap95.asm,shotmap95.bin
; The bytes are src/core/shotmap95.ts; src/core/shotmap.ts makes Params and what they point to. The STATS tab's
; lists with SHOT MAP are nhl95hacks.ts's (docs/asm/shotmapmenu95.asm).
;
; As NHL 94's, but:
; - RAM: NHL '95's (ram95.asm), the notes at $FFDD00 (in the room Match Viewer found unused).
; - doshot's cmpi is #SPAshotb = $176E.
; - SetupScreen with d1 = $18 (as NHL '95's QR code), through Params.
; - StartGame's jsr (ReadJoy1).l ($9BF2) is the hook: the code empties the notes and jumps to ReadJoy1.
; - The drawing is on the window, then copied to plane A, so it shows whichever the screen has on top.
; Entries (each a bra.w):
;   +0  doshot's cmpi.w #$176E,$58(a3) ($84BEE), after bset #sf2shot: a3 = the shooter
;   +4  ChkShotStat's bclr #sf2shot,(sflags2).w ($8ABEE), before bne.w .Cwdupdate: Z as the bclr leaves it; also
;       the "Count stick deflections as shots" code's own bclr, when that is in, before its beq (a stick save)
;   +8  ChkShotStat's .foundplayer move.w SCnum(a2),d0 ($8AC5E): the jsr is followed by bra.s .addShot
;   +12 a2touchpuck's bclr #sf2shot,(sflags2).w ($81492): a2 = the player touching the puck
;   +16 the menu item "SHOT MAP" (the pause menu's STATS tab)
;   +20 StartGame's jsr (ReadJoy1).l ($9BF2)
;
; The notes, at LOG: count, the shot not yet settled (-1 none), its shooter's SCnum, gsp and clock at the last note,
; the view, a mark; from LOG+16 4 bytes a shot: x on the screen (word), y (byte), and kind (bits 0-1: 0 missed,
; 1 save, 2 blocked, 3 goal) + visitors (bit 2) + period (bits 3-4, gsp 0-3). Home shoots to the right.

GMODE		equ	$FFFFBEF0	; bit 0 clock stopped, bit 4 highlight
GMODE2		equ	$FFFFBF00	; bit 0 shootout
SFLAGS2		equ	$FFFFBEF4	; bit 4 sf2shot
SFLAGS4		equ	$FFFFBEFA	; bit 0 a goal is being scored
GSP		equ	$FFFFC020
CLOCK		equ	$FFFFC022	; seconds left in the period
SHOTPL		equ	$FFFFBAD6	; shotplayer
OBJS		equ	$FFFFAC62	; SortCords: 128 bytes an object
HOMEST		equ	$FFFFC288
AWAYST		equ	$FFFFC5EE
READJOY1	equ	$0007A4B0
BODYHIT		equ	$0007BCCC	; puckbody's .hit: jsr (a2touchpuck).l returns here (24(sp) in Touch, past its
					; return and movem; a2touchpuck pushes nothing before the bclr, and the other
					; options' hooks in it return with the stack as they found it)
LOG		equ	$FFFFDD00
CELLS		equ	$FFFFE000	; the drawing's tile for each cell of rows 5-23 (38 a row), 0 none
COUNTS		equ	$FFFFE600	; 8 words: visitors' missed, saves, blocked, goals, then home's
BUF		equ	$FFFFE620	; 8 bytes of text
PALSAVE		equ	$FFFFE700
ROWBUF		equ	$FFFFE780	; a map row (40 words) on its way to plane A
VDATA		equ	$C00000

L_COUNT		equ	0
L_PEND		equ	2
L_SHOOTER	equ	4
L_GSP		equ	6
L_CLOCK		equ	8
L_VIEW		equ	10
L_MARK		equ	12
L_SHOTS		equ	16
MAXSHOTS	equ	184
MAGIC		equ	$534D		; 'SM'

RX0		equ	8		; the cells' left edge (pixels), 38 cells
RY0		equ	40		; their top (row 5), 19 rows
RCOLS		equ	38
RROWS		equ	19

P_SETUP		equ	0	; l SetupScreen
P_EXIT		equ	4	; l ExitStatsScreen
P_JOY		equ	8	; l the stats screens' pad read: d1 = new presses
P_WAIT		equ	12	; l the frame wait
P_PAL		equ	16	; l palfadenew
P_VDPV		equ	20	; l VSCRLPM (VmMAP1 +4, Map1col +6, VmMAP2 +8, VmMAP3 +$C, Map3col +$E)
P_TILES		equ	24	; l the rink's tiles, then the font's
P_MAPB		equ	28	; l plane B: 28 rows of 40 map words
P_COLOURS	equ	32	; l 32 colours: lines 0 and 1
P_ASCII		equ	36	; l 64 bytes: the font tile of characters 32-95 (0 the blank)
P_FIRST		equ	40	; w the first tile
P_TCOUNT	equ	42	; w the rink's and the font's tiles
P_FONT		equ	44	; w the font's first tile
P_LAST		equ	46	; w the tile after the last one the drawing may use

		bra.w	Shot
		bra.w	Count
		bra.w	Second
		bra.w	Touch
		bra.w	Menu
		bra.w	Start

; ------------------------------------------------------------------------------------------- noting
Start
		clr.w	(LOG).w
		jmp	(READJOY1).l

Shot
		movem.l	d0-d2/a0,-(sp)
		movea.l	a3,a0
		moveq	#0,d2
		bsr.w	Add
		lea	(LOG).w,a0
		move.w	d0,L_PEND(a0)
		move.w	$52(a3),L_SHOOTER(a0)
		movem.l	(sp)+,d0-d2/a0
		cmpi.w	#$176E,$58(a3)
		rts

Count
		btst	#4,(SFLAGS2).w
		beq.s	.out
		movem.l	d0-d2/a0-a1,-(sp)
		moveq	#1,d2
		btst	#0,(SFLAGS4).w
		beq.s	.kind
		moveq	#3,d2
.kind
		lea	(LOG).w,a1
		move.w	(SHOTPL).w,d1
		move.w	L_PEND(a1),d0
		bmi.s	.new
		cmp.w	L_SHOOTER(a1),d1
		bne.s	.new
		bsr.w	SetKind
		bra.s	.done
.new
		movea.w	#OBJS&$FFFF,a0
		lsl.w	#7,d1
		adda.w	d1,a0
		bsr.w	Add
.done
		move.w	#-1,L_PEND(a1)
		movem.l	(sp)+,d0-d2/a0-a1
.out
		bclr	#4,(SFLAGS2).w
		rts

Second
		movem.l	d0-d2/a0,-(sp)
		movea.l	a2,a0
		moveq	#3,d2
		bsr.w	Add
		movem.l	(sp)+,d0-d2/a0
		move.w	$52(a2),d0
		rts

Touch
		btst	#4,(SFLAGS2).w
		beq.s	.out
		btst	#0,(GMODE).w		; not with the clock stopped or in a highlight
		bne.s	.out
		btst	#4,(GMODE).w
		bne.s	.out
		movem.l	d0-d2/a0-a1,-(sp)
		lea	(LOG).w,a1
		move.w	L_PEND(a1),d0
		bmi.s	.done
		move.w	L_SHOOTER(a1),d1
		lsl.w	#7,d1
		movea.w	#OBJS&$FFFF,a0
		adda.w	d1,a0
		move.b	$62(a0),d1
		move.b	$62(a2),d2
		eor.b	d2,d1
		btst	#6,d1
		beq.s	.clear			; a teammate: it stays missed
		tst.w	$34(a2)			; their goalie: missed too (ChkShotStat never counts this shot)
		beq.s	.clear
		cmpi.l	#BODYHIT,24(sp)		; only their body (a2touchpuck called from puckbody's .hit), as the
		bne.s	.clear			; Blocked Shots option counts: a stick or a catch leaves it missed
		moveq	#2,d2			; a skater of the other team's body: blocked
		bsr.w	SetKind
.clear
		move.w	#-1,L_PEND(a1)
.done
		movem.l	(sp)+,d0-d2/a0-a1
.out
		bclr	#4,(SFLAGS2).w
		rts

; Shot d0's kind becomes d2.
SetKind
		movem.l	d0/a0,-(sp)
		lea	(LOG+L_SHOTS).w,a0
		lsl.w	#2,d0
		andi.b	#$FC,3(a0,d0.w)
		or.b	d2,3(a0,d0.w)
		movem.l	(sp)+,d0/a0
		rts

; A shot of kind d2 by the player at a0, where they are. d0 = its number, -1 if none.
Add
		movem.l	d1-d4/a1,-(sp)
		moveq	#-1,d0
		btst	#0,(GMODE).w
		bne.w	.out
		btst	#4,(GMODE).w
		bne.w	.out
		btst	#0,(GMODE2).w
		bne.w	.out
		lea	(LOG).w,a1
		move.w	(GSP).w,d3
		move.w	(CLOCK).w,d4
		cmpi.w	#MAGIC,L_MARK(a1)
		bne.s	.fresh
		cmpi.w	#MAXSHOTS,(a1)
		bhi.s	.fresh
		tst.w	(a1)
		beq.s	.fresh
		cmp.w	L_GSP(a1),d3
		blo.s	.fresh			; an earlier period: a new game
		bne.s	.keep
		tst.w	d3
		bne.s	.keep
		cmp.w	L_CLOCK(a1),d4
		bls.s	.keep
.fresh						; the first period with more time left: a new game
		clr.w	(a1)
		move.w	#-1,L_PEND(a1)
		move.w	#MAGIC,L_MARK(a1)
.keep
		move.w	d3,L_GSP(a1)
		move.w	d4,L_CLOCK(a1)
		move.w	(a1),d0
		cmpi.w	#MAXSHOTS,d0
		bhs.s	.full
		addq.w	#1,(a1)
		move.w	d0,d1
		lsl.w	#2,d1
		lea	L_SHOTS(a1,d1.w),a1
		cmpi.w	#3,d3
		bls.s	.per
		moveq	#3,d3
.per
		move.b	d3,d1
		lsl.b	#3,d1
		or.b	d2,d1
		move.w	(a0),d3			; x
		move.w	$14(a0),d4		; y
		btst	#7,$62(a0)		; shooting at the top goal?
		bne.s	.up
		neg.w	d3
		neg.w	d4
.up
		asr.w	#1,d3
		asr.w	#1,d4
		btst	#6,$62(a0)		; visitors?
		beq.s	.home
		bset	#2,d1
		neg.w	d3
		neg.w	d4
.home
		addi.w	#160,d4
		addi.w	#108,d3
		cmpi.w	#RX0,d4
		bge.s	.x1
		moveq	#RX0,d4
.x1
		cmpi.w	#RX0+RCOLS*8-1,d4
		ble.s	.x2
		move.w	#RX0+RCOLS*8-1,d4
.x2
		cmpi.w	#RY0,d3
		bge.s	.y1
		moveq	#RY0,d3
.y1
		cmpi.w	#RY0+17*8-1,d3
		ble.s	.y2
		move.w	#RY0+17*8-1,d3
.y2
		move.w	d4,(a1)
		move.b	d3,2(a1)
		move.b	d1,3(a1)
		bra.s	.out
.full
		moveq	#-1,d0
.out
		movem.l	(sp)+,d1-d4/a1
		rts

; ------------------------------------------------------------------------------------------- the screen
Menu
		moveq	#$D,d0
		moveq	#$18,d1
		movea.l	Params+P_SETUP(pc),a0
		jsr	(a0)
		bsr.s	ShowMap
		movea.l	Params+P_EXIT(pc),a0
		jmp	(a0)

ShowMap
		movem.l	d0-d7/a0-a6,-(sp)
		lea	Params(pc),a6
		movea.l	P_PAL(a6),a0		; palfadenew kept
		lea	(PALSAVE).w,a1
		moveq	#31,d0
.save
		move.l	(a0)+,(a1)+
		dbf	d0,.save
		move.w	sr,-(sp)
		move.w	#$2700,sr
		lea	VDATA,a2
		move.w	#$8F02,4(a2)		; auto-increment 2
		move.w	P_FIRST(a6),d0
		bsr.w	VramTile
		movea.l	P_TILES(a6),a0
		move.w	P_TCOUNT(a6),d1
		lsl.w	#3,d1
		subq.w	#1,d1
.tiles
		move.l	(a0)+,(a2)
		dbf	d1,.tiles
		movea.l	P_VDPV(a6),a4
		move.w	8(a4),d0		; plane B: the rink
		move.w	6(a4),d1
		movea.l	P_MAPB(a6),a1
		bsr.w	MapRows
		move.w	4(a4),d0		; plane A: blank (DrawView copies the window to it)
		move.w	6(a4),d1
		bsr.w	Blank
		moveq	#0,d0			; no scroll (SetupScreen put the table at 0)
		bsr.w	VramAt
		clr.l	(a2)
		move.l	#$40000010,4(a2)
		clr.l	(a2)
		movea.l	P_PAL(a6),a0		; the colours, kept in palfadenew too
		movea.l	P_COLOURS(a6),a1
		move.l	#$C0000000,4(a2)
		moveq	#31,d0
.colour
		move.w	(a1),(a2)
		move.w	(a1)+,(a0)+
		dbf	d0,.colour
		move.w	#$8700,4(a2)		; backdrop: line 0, colour 0
		move.w	(sp)+,sr
		lea	(LOG).w,a5
		clr.w	L_VIEW(a5)
		bsr.w	DrawView
.wait
		movea.l	P_WAIT(a6),a0
		jsr	(a0)
		movea.l	P_JOY(a6),a0
		jsr	(a0)
		lea	Params(pc),a6
		lea	(LOG).w,a5
		move.w	d1,d2
		andi.w	#$F0,d2			; A, B, C or Start: back
		bne.s	.leave
		bsr.w	Views			; d0 = the last view
		move.w	L_VIEW(a5),d2
		btst	#2,d1			; left
		beq.s	.right
		subq.w	#1,d2
		bpl.s	.set
		move.w	d0,d2
		bra.s	.set
.right
		btst	#3,d1
		beq.s	.wait
		addq.w	#1,d2
		cmp.w	d0,d2
		bls.s	.set
		moveq	#0,d2
.set
		move.w	d2,L_VIEW(a5)
		bsr.w	DrawView
		bra.s	.wait
.leave
		movea.l	P_PAL(a6),a0		; palfadenew back as it was
		lea	(PALSAVE).w,a1
		moveq	#31,d0
.back
		move.l	(a1)+,(a0)+
		dbf	d0,.back
		movem.l	(sp)+,d0-d7/a0-a6
		rts

; d0 = the number of shots noted (0 if the notes are not this code's).
Shots
		moveq	#0,d0
		cmpi.w	#MAGIC,L_MARK(a5)
		bne.s	.out
		move.w	(a5),d0
		cmpi.w	#MAXSHOTS,d0
		bls.s	.out
		moveq	#0,d0
.out
		rts

; d0 = the last view: periods played (3 at most), and any period (overtime too) a shot was noted in, so that in a
; pause during play the period being played has its view once it has a shot (Match Viewer, 2026-12-15).
Views
		movem.l	d1/d7/a0,-(sp)
		move.w	(GSP).w,d1
		cmpi.w	#3,d1
		bls.s	.p
		moveq	#3,d1
.p
		bsr.s	Shots
		move.w	d0,d7
		lea	L_SHOTS(a5),a0
		bra.s	.next
.loop
		move.b	3(a0),d0
		lsr.b	#3,d0
		andi.w	#3,d0
		addq.w	#1,d0			; the shot's period's view
		cmp.w	d0,d1
		bhs.s	.n
		move.w	d0,d1
.n
		addq.w	#4,a0
.next
		dbf	d7,.loop
		move.w	d1,d0
		movem.l	(sp)+,d1/d7/a0
		rts

; The marks, the counts and the words for view L_VIEW (0 all, 1-4 a period).
DrawView
		movem.l	d0-d7/a0-a4,-(sp)
		move.w	sr,-(sp)
		move.w	#$2700,sr
		lea	VDATA,a2
		movea.l	P_VDPV(a6),a4
		move.w	$C(a4),d0		; the window blank
		move.w	$E(a4),d1
		bsr.w	Blank
		lea	(CELLS).w,a0
		move.w	#RCOLS*RROWS-1,d0
.clr
		clr.w	(a0)+
		dbf	d0,.clr
		lea	(COUNTS).w,a0
		clr.l	(a0)+
		clr.l	(a0)+
		clr.l	(a0)+
		clr.l	(a0)+
		move.w	P_FIRST(a6),d0		; the next tile: after the font's
		add.w	P_TCOUNT(a6),d0
		move.w	d0,d6
		bsr.w	Shots
		move.w	d0,d7
		lea	L_SHOTS(a5),a3
		bra.w	.next
.shot
		move.b	3(a3),d2
		move.w	L_VIEW(a5),d0
		beq.s	.all
		subq.w	#1,d0
		move.b	d2,d1
		lsr.b	#3,d1
		andi.w	#3,d1
		cmp.w	d0,d1
		bne.s	.skip
.all
		moveq	#0,d0			; count it: visitors first
		move.b	d2,d0
		andi.w	#7,d0
		eori.w	#4,d0
		add.w	d0,d0
		lea	(COUNTS).w,a0
		addq.w	#1,0(a0,d0.w)
		move.w	(a3),d3
		moveq	#0,d4
		move.b	2(a3),d4
		andi.w	#3,d2
		bsr.w	Mark
.skip
		addq.w	#4,a3
.next
		dbf	d7,.shot
		; The key: a mark of each kind before its word.
		lea	Key(pc),a3
.key
		move.w	(a3)+,d2
		bmi.s	.words
		move.w	(a3)+,d3
		move.w	(a3)+,d4
		bsr.w	Mark
		bra.s	.key
.words
		lea	Words(pc),a3
.word
		move.w	(a3)+,d0
		bmi.s	.view
		move.w	(a3)+,d1
		movea.l	a3,a0
		bsr.w	Print
.skipword
		tst.b	(a3)+
		bne.s	.skipword
		move.l	a3,d0
		addq.l	#1,d0
		andi.w	#$FFFE,d0
		movea.l	d0,a3
		bra.s	.word
.view
		move.w	L_VIEW(a5),d0
		add.w	d0,d0
		lea	ViewNames(pc),a0
		adda.w	0(a0,d0.w),a0
		moveq	#27,d0
		moveq	#1,d1
		bsr.w	Print
		; The teams: visitors on the left, home on the right, above the rink and before their counts.
		lea	(AWAYST).w,a0
		moveq	#1,d0
		moveq	#3,d1
		bsr.w	Team
		moveq	#1,d0
		moveq	#24,d1
		bsr.w	Team
		lea	(HOMEST).w,a0
		moveq	#35,d0
		moveq	#3,d1
		bsr.w	Team
		moveq	#1,d0
		moveq	#25,d1
		bsr.w	Team
		; The counts: goals, saves, missed, blocked under their words.
		lea	(COUNTS).w,a3
		moveq	#24,d1
		bsr.s	CountRow
		lea	(COUNTS+8).w,a3
		moveq	#25,d1
		bsr.s	CountRow
		bsr.w	Mirror
		move.w	(sp)+,sr
		movem.l	(sp)+,d0-d7/a0-a4
		rts

; A team's counts (a3: missed, saves, blocked, goals) on row d1.
CountRow
		move.w	6(a3),d2
		moveq	#11,d0
		bsr.w	Number
		move.w	2(a3),d2
		moveq	#17,d0
		bsr.w	Number
		move.w	(a3),d2
		moveq	#23,d0
		bsr.w	Number
		move.w	4(a3),d2
		moveq	#30,d0
		bsr.w	Number
		move.w	2(a3),d2		; shots on goal: saves and goals
		add.w	6(a3),d2
		moveq	#37,d0
		bra.w	Number

; The team's initials (team struct a0, its data address at +$1E: the names' second text) at column d0, row d1.
Team
		movem.l	d0-d2/a0-a1,-(sp)
		movea.l	$1E(a0),a1
		move.w	4(a1),d2
		adda.w	d2,a1			; the location
		adda.w	(a1),a1			; the initials
		lea	(BUF).w,a0
		move.w	(a1)+,d2
		subq.w	#3,d2			; the characters less 1
		bmi.s	.end
		cmpi.w	#3,d2
		bls.s	.copy
		moveq	#3,d2			; 4 at most
.copy
		move.b	(a1)+,(a0)+
		dbf	d2,.copy
.end
		clr.b	(a0)
		lea	(BUF).w,a0
		bsr.s	Print
		movem.l	(sp)+,d0-d2/a0-a1
		rts

; Text a0 (ending with 0) at column d0, row d1 of the window.
Print
		movem.l	d0-d3/a0-a1,-(sp)
		bsr.w	Cell
		movea.l	P_ASCII(a6),a1
.char
		moveq	#0,d2
		move.b	(a0)+,d2
		beq.s	.out
		cmpi.b	#'a',d2
		blo.s	.upper
		cmpi.b	#'z',d2
		bhi.s	.upper
		subi.b	#32,d2
.upper
		subi.w	#32,d2
		bmi.s	.blank
		cmpi.w	#63,d2
		bls.s	.known
.blank
		moveq	#0,d2
.known
		moveq	#0,d3
		move.b	0(a1,d2.w),d3
		add.w	P_FONT(a6),d3
		ori.w	#$2000,d3
		move.w	d3,(a2)
		bra.s	.char
.out
		movem.l	(sp)+,d0-d3/a0-a1
		rts

; Number d2 (0-999), its last digit at column d0, row d1.
Number
		movem.l	d0-d3/a0,-(sp)
		lea	(BUF+4).w,a0
		clr.b	(a0)
		moveq	#2,d3
.digit
		ext.l	d2
		divu.w	#10,d2
		swap	d2
		addi.b	#'0',d2
		move.b	d2,-(a0)
		subq.w	#1,d0
		clr.w	d2
		swap	d2
		tst.w	d2
		dbeq	d3,.digit
		addq.w	#1,d0
		bsr.s	Print
		movem.l	(sp)+,d0-d3/a0
		rts

; The VDP to write at column d0, row d1 of the window.
Cell
		movem.l	d0-d2,-(sp)
		move.w	$E(a4),d2
		lsl.w	d2,d1
		add.w	d0,d1
		add.w	d1,d1
		move.w	$C(a4),d0
		add.w	d1,d0
		bsr.w	VramAt
		movem.l	(sp)+,d0-d2
		rts

; The window's 28 rows of 40 cells copied to plane A.
Mirror
		movem.l	d0-d4/a0,-(sp)
		moveq	#0,d3
.row
		move.w	d3,d4
		move.w	$E(a4),d1
		lsl.w	d1,d4
		add.w	d4,d4
		move.w	$C(a4),d0
		add.w	d4,d0
		bsr.w	VramRead
		lea	(ROWBUF).w,a0
		moveq	#39,d2
.in
		move.w	(a2),(a0)+
		dbf	d2,.in
		move.w	d3,d4
		move.w	6(a4),d1
		lsl.w	d1,d4
		add.w	d4,d4
		move.w	4(a4),d0
		add.w	d4,d0
		bsr.w	VramAt
		lea	(ROWBUF).w,a0
		moveq	#39,d2
.out
		move.w	(a0)+,(a2)
		dbf	d2,.out
		addq.w	#1,d3
		cmpi.w	#28,d3
		blt.s	.row
		movem.l	(sp)+,d0-d4/a0
		rts

; Mark kind d2 at x d3, y d4: its pixels from Shapes.
Mark
		movem.l	d0-d5/a0,-(sp)
		add.w	d2,d2
		lea	Shapes(pc),a0
		adda.w	0(a0,d2.w),a0
.pixel
		move.b	(a0)+,d0
		cmpi.b	#$80,d0
		beq.s	.out
		move.b	(a0)+,d1
		moveq	#0,d5
		move.b	(a0)+,d5
		ext.w	d0
		ext.w	d1
		add.w	d3,d0
		add.w	d4,d1
		bsr.s	Pixel
		bra.s	.pixel
.out
		movem.l	(sp)+,d0-d5/a0
		rts

; Colour d5 of line 1 at x d0, y d1, in the cell's own tile (made, blank, at the first pixel in it).
Pixel
		movem.l	d0-d4/a0,-(sp)
		subi.w	#RX0,d0
		bmi.w	.out
		cmpi.w	#RCOLS*8,d0
		bhs.w	.out
		subi.w	#RY0,d1
		bmi.w	.out
		cmpi.w	#RROWS*8,d1
		bhs.w	.out
		move.w	d1,d2
		lsr.w	#3,d2
		mulu.w	#RCOLS,d2
		move.w	d0,d3
		lsr.w	#3,d3
		add.w	d3,d2
		add.w	d2,d2
		lea	(CELLS).w,a0
		move.w	0(a0,d2.w),d4
		bne.s	.have
		cmp.w	P_LAST(a6),d6
		bhs.s	.out			; no tiles left
		move.w	d6,d4
		addq.w	#1,d6
		move.w	d4,0(a0,d2.w)
		movem.l	d0-d1,-(sp)
		move.w	d4,d0
		bsr.w	VramTile
		moveq	#7,d0
.zero
		clr.l	(a2)
		dbf	d0,.zero
		move.w	d3,d0			; the cell on the window
		addq.w	#RX0/8,d0
		move.w	d1,-(sp)
		lsr.w	#3,d1
		addq.w	#RY0/8,d1
		bsr.w	Cell
		move.w	(sp)+,d1
		move.w	d4,d2
		ori.w	#$2000,d2
		move.w	d2,(a2)
		movem.l	(sp)+,d0-d1
.have
		lsl.w	#5,d4			; the pixel's word: tile * 32 + row * 4 + (x & 4) / 2
		andi.w	#7,d1
		lsl.w	#2,d1
		add.w	d1,d4
		move.w	d0,d1
		andi.w	#4,d1
		lsr.w	#1,d1
		add.w	d1,d4
		andi.w	#3,d0			; its nibble: 12 - (x & 3) * 4
		lsl.w	#2,d0
		moveq	#12,d1
		sub.w	d0,d1
		move.w	d4,d0
		bsr.w	VramRead
		move.w	(a2),d2
		moveq	#$F,d3
		lsl.w	d1,d3
		not.w	d3
		and.w	d3,d2
		move.w	d5,d3
		lsl.w	d1,d3
		or.w	d3,d2
		move.w	d4,d0
		bsr.s	VramAt
		move.w	d2,(a2)
.out
		movem.l	(sp)+,d0-d4/a0
		rts

; Map rows at VRAM d0, 2^d1 cells a row: 28 rows of 40 from a1.
MapRows
		movem.l	d0-d4,-(sp)
		moveq	#0,d3
.row
		move.w	d3,d4
		lsl.w	d1,d4
		add.w	d4,d4
		move.l	d0,-(sp)
		add.w	d4,d0
		bsr.s	VramAt
		move.l	(sp)+,d0
		moveq	#39,d4
.cell
		move.w	(a1)+,(a2)
		dbf	d4,.cell
		addq.w	#1,d3
		cmpi.w	#28,d3
		blt.s	.row
		movem.l	(sp)+,d0-d4
		rts

; The same, every cell the font's blank.
Blank
		movem.l	d0-d4,-(sp)
		moveq	#0,d3
.row
		move.w	d3,d4
		lsl.w	d1,d4
		add.w	d4,d4
		move.l	d0,-(sp)
		add.w	d4,d0
		bsr.s	VramAt
		move.l	(sp)+,d0
		move.w	P_FONT(a6),d2
		moveq	#39,d4
.cell
		move.w	d2,(a2)
		dbf	d4,.cell
		addq.w	#1,d3
		cmpi.w	#28,d3
		blt.s	.row
		movem.l	(sp)+,d0-d4
		rts

VramTile
		lsl.w	#5,d0
VramAt
		move.l	d0,-(sp)
		andi.l	#$FFFF,d0
		lsl.l	#2,d0
		lsr.w	#2,d0
		ori.w	#$4000,d0
		swap	d0
		andi.w	#3,d0
		move.l	d0,4(a2)
		move.l	(sp)+,d0
		rts

VramRead
		move.l	d0,-(sp)
		andi.l	#$FFFF,d0
		lsl.l	#2,d0
		lsr.w	#2,d0
		swap	d0
		andi.w	#3,d0
		move.l	d0,4(a2)
		move.l	(sp)+,d0
		rts

; ------------------------------------------------------------------------------------------- data
; Marks: x, y, colour (line 1) bytes, $80 ends. 0 missed (a cross), 1 save (a square), 2 blocked (a ring), 3 goal.
Shapes
		dc.w	Missed-Shapes,Save-Shapes,Blocked-Shapes,Goal-Shapes
Missed
		dc.b	-1,-1,3, 1,-1,3, 0,0,3, -1,1,3, 1,1,3, $80
Save
		dc.b	-1,-1,2, 0,-1,2, 1,-1,2, -1,0,2, 0,0,2, 1,0,2, -1,1,2, 0,1,2, 1,1,2, $80
Blocked
		dc.b	-1,-1,4, 0,-1,4, 1,-1,4, -1,0,4, 1,0,4, -1,1,4, 0,1,4, 1,1,4, $80
Goal
		dc.b	-1,-2,1, 0,-2,1, 1,-2,1
		dc.b	-2,-1,1, -1,-1,1, 0,-1,1, 1,-1,1, 2,-1,1
		dc.b	-2,0,1, -1,0,1, 0,0,1, 1,0,1, 2,0,1
		dc.b	-2,1,1, -1,1,1, 0,1,1, 1,1,1, 2,1,1
		dc.b	-1,2,1, 0,2,1, 1,2,1, $80
		even

; The key's marks: kind, x, y (row 23, before each word); -1 ends.
Key
		dc.w	3,8*8-6,187, 1,14*8-6,187, 0,20*8-6,187, 2,26*8-6,187, -1

; Words: column, row, text; -1 ends.
Words
		dc.w	1,1
		dc.b	'SHOT MAP',0
		even
		dc.w	8,23
		dc.b	'GOAL',0
		even
		dc.w	14,23
		dc.b	'SAVE',0
		even
		dc.w	20,23
		dc.b	'MISS',0
		even
		dc.w	26,23
		dc.b	'BLOCK',0
		even
		dc.w	33,23
		dc.b	'SHOTS',0
		even
		dc.w	1,27
		dc.b	'< > PERIOD',0
		even
		dc.w	29,27
		dc.b	'A B C BACK',0
		even
		dc.w	-1

ViewNames
		dc.w	.all-ViewNames,.p1-ViewNames,.p2-ViewNames,.p3-ViewNames,.ot-ViewNames
.all		dc.b	'ALL PERIODS',0
.p1		dc.b	' 1ST PERIOD',0
.p2		dc.b	' 2ND PERIOD',0
.p3		dc.b	' 3RD PERIOD',0
.ot		dc.b	'   OVERTIME',0
		even

		even
Params
