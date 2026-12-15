; NOSE4Web's box-score QR code from the end-of-game menu, and after the game (NHL '95 Genesis). The source of
; QR_MENU95_CODE in src/core/nhl95hacks.ts.
; Assembled with SNASM68k (assembler/Assembler.exe in the abdulahmad NHL94Genesis repository):
;   Assembler.exe /p /o l. /o op- /o os- /o ow- boxqrmenu95.asm,boxqrmenu95.bin
; '95 has no end-of-game menu of its own: at game over, Intermission runs the pause menu. Its STATS tab's lists are
; StatsMenus + menuitemoffset (0 regular, $74 playoffs, $F0 season games). Three entries (bra.w):
;   +0  the menu item "QR CODE", last in NOSE4Web's copies of those three lists
;   +4  SetStatsMenuItems' move.l #StatsMenus,(menulist).l ($7E7A8, + 2 nops): the same, then at the end of the game
;       (gsp 4) menuitemoffset moved to the copy of its list, so the item is never there in a pause during play;
;       menulist stays StatsMenus, which the menu compares with to know the tab
;   +8  Intermission's jsr UpdateRecords ($9FE2), which runs only at the end of the game: with "QR code after the
;       game" on, it becomes jsr here
; show: the box-score QR code's ShowCode (its code + $42); copies: the copies' addresses for offsets 0, $74, $F0.

gsp		equ	$FFFFC020
gmode2		equ	$FFFFBF00	; bit 0: a shootout
sflags9		equ	$FFFFBF06	; bit 7: Practice Mode
sflags12	equ	$FFFFBF0E	; bit 0: Intermission's menu (any team's pad works it)
smallfontchars	equ	$FFFFAC16	; Pausemode keeps it from its start to its end
menulist	equ	$FFFFCAE2
menuitemoffset	equ	$FFFFCAEA
StatsMenus	equ	$7F48A
SetupScreen	equ	$9C5B8		; the stats screens' start: blank, 40 cells, the background
ExitStatsScreen	equ	$8546E		; forceblack, then DrawMenuScreen, rts
forceblack	equ	$7A02A
UpdateRecords	equ	$9C01A

		bra.w	menu
		bra.w	lists
		bra.w	after

; The screen as the stats screens set it up, the code until a button, then the menu again.
menu		bsr.s	code
		jmp	(ExitStatsScreen).l

code		moveq	#$D,d0
		moveq	#$18,d1
		jsr	(SetupScreen).l
		movea.l	show(pc),a0
		jmp	(a0)

; The STATS tab: at the end of the game, the copy of the list with QR CODE.
lists		move.l	#StatsMenus,(menulist).l
		cmpi.w	#4,(gsp).w
		bne.s	.out
		movem.l	d0-d1/a0,-(sp)
		move.l	(menuitemoffset).l,d0
		lea	copies(pc),a0
		moveq	#0,d1
		tst.l	d0
		beq.s	.set
		addq.w	#4,a0
		cmpi.l	#$74,d0
		beq.s	.set
		addq.w	#4,a0
		cmpi.l	#$F0,d0
		bne.s	.done
.set		move.l	(a0),d1
		subi.l	#StatsMenus,d1
		move.l	d1,(menuitemoffset).l
.done		movem.l	(sp)+,d0-d1/a0
.out		rts

; At the end of the game: the records as before, then the code (not after a shootout-only game or in Practice Mode),
; then black for the pause menu to draw itself.
after		jsr	(UpdateRecords).l
		btst	#0,(gmode2).w
		bne.s	.out
		btst	#7,(sflags9).w
		bne.s	.out
		movem.l	d0-d7/a0-a6,-(sp)
		move.w	(smallfontchars).w,-(sp)
		move.b	(sflags12).w,-(sp)
		bset	#0,(sflags12).w
		bsr.w	code
		jsr	(forceblack).l
		move.b	(sp)+,(sflags12).w
		move.w	(sp)+,(smallfontchars).w
		movem.l	(sp)+,d0-d7/a0-a6
.out		rts

		even
show		dc.l	0
copies		dc.l	0,0,0
