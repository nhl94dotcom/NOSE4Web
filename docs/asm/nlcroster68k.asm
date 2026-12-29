; NOSE4Web's "NLC in Team Roster" for NHL 94 Genesis. The source of nlcRosterCode in src/core/hacks.ts.
; Assembled with SNASM68k (assembler/Assembler.exe in the abdulahmad NHL94Genesis repository):
;   Assembler.exe /p /o l. /o op- /o os- /o ow- nlcroster68k.asm,nlcroster68k.bin
; Team Roster shows page 0, the goalies, and 1-7, the lines Sc1 to PK2. This puts NLC in as page 4, before PP1, as in
; NLC in Edit Lines, so PP1 to PK2 are pages 5-8. In place: the scroll limit ($8B16) goes from $380 to $400, and the
; penalty kill's pages, with four rows, come after page 6, not 5 ($8C7A).
; (The first version, live for a day, had NLC last, as page 8.)

tmline		equ	$16
tmdata		equ	$1E
tmflags		equ	$30
LineSets	equ	6
tmlines		equ	$16A
PlayerStatMenuTxt equ	$8CBE
AdvanceStringPtr equ	$13510

; Title: jsr from DisplayPlayerList's lea PlayerStatMenuTxt,a1 / jsr AdvanceStringPtr ($8BBA). d0 = the page.
title
		cmpi.w	#4,d0
		beq.s	.nlc
		blt.s	.game
		subq.w	#1,d0
.game
		lea	(PlayerStatMenuTxt).l,a1
		jmp	(AdvanceStringPtr).l
.nlc
		lea	name(pc),a1
		rts

; Line: jsr from asl.w #3,d0 / lea tmlines(a2),a3 ($8C66). d0 = the page - 1; the game adds d0 and 1 to a3 after it.
line
		cmpi.w	#3,d0
		beq.s	.nlc
		blt.s	.game
		subq.w	#1,d0
.game
		asl.w	#3,d0
		lea	tmlines(a2),a3
		rts
.nlc
		move.l	a1,-(sp)
		bsr.s	get
		movea.l	a1,a3
		movea.l	(sp)+,a1
		moveq	#0,d0
		rts

; Open: jsr from TeamRosterScreen's moveq #1,d0 / add.w tmline(a2),d0 ($89B4). d0 = the page it starts on, the line the
; team is on. On line 0, flag 5 says the team is on NLC (The NLC line when no line is chosen; else it is never set).
open
		move.w	tmline(a2),d0
		beq.s	.first
		cmpi.w	#3,d0
		blt.s	.one
		addq.w	#1,d0
.one
		addq.w	#1,d0
		rts
.first
		moveq	#1,d0
		btst	#5,tmflags(a2)
		beq.s	.x
		moveq	#4,d0
.x
		rts

; a1 = the team's NLC line. With NLC in Edit Lines on, this is a jmp to its copy (NLC_TAIL).
get
		movea.l	tmdata(a2),a1
		adda.w	LineSets(a1),a1
		rts

; The title is the league's: 14 characters between the arrows.
name
		dc.w	$12
		dc.b	'{No Line Change}'
