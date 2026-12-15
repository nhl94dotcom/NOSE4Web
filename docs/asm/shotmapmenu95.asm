; NOSE4Web's shot map for NHL '95 Genesis: SHOT MAP on the pause menu's STATS tab. Position independent.
; Assembled with SNASM68k: Assembler.exe /p /o l. /o op- /o os- /o ow- shotmapmenu95.asm,shotmapmenu95.bin
; The bytes are SM_MENU95_CODE in src/core/nhl95hacks.ts, which puts Prev and the pairs after them.
;
; SetStatsMenuItems sets menuitemoffset by the game (0, $74 playoffs, $F0 season games, $66 shootout and Practice
; Mode), then move.l #StatsMenus,(menulist).l at $7E7A8 (10 bytes) becomes jsr Lists + 2 nops. Lists does that move
; (or calls Prev, the box-score QR code's own code for this hook, when it is in), then looks up the list menuitemoffset
; now leads to (StatsMenus + menuitemoffset) in the pairs: a list and its copy with SHOT MAP last. Found, menuitemoffset
; leads to the copy. Every register kept.

STATSMENUS	equ	$0007F48A
MENULIST	equ	$FFFFCAE2
MENUOFF		equ	$FFFFCAEA

Lists
		movem.l	d0-d1/a0,-(sp)
		move.l	Prev(pc),d0		; the QR code's code for this hook, or 0
		beq.s	.own
		movea.l	d0,a0
		jsr	(a0)
		bra.s	.map
.own
		move.l	#STATSMENUS,(MENULIST).l
.map
		move.l	(MENUOFF).l,d0
		addi.l	#STATSMENUS,d0		; the list shown
		lea	Pairs(pc),a0
		move.w	PairCount(pc),d1
		bra.s	.next
.find
		cmp.l	(a0)+,d0
		beq.s	.found
		addq.w	#4,a0
.next
		dbf	d1,.find
		bra.s	.out
.found
		move.l	(a0),d0
		subi.l	#STATSMENUS,d0
		move.l	d0,(MENUOFF).l
.out
		movem.l	(sp)+,d0-d1/a0
		rts

Prev		dc.l	0
PairCount	dc.w	0
Pairs
