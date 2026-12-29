; NOSE4Web's "NLC in Team Roster" for NHL 94 Genesis. The source of NLC_ROSTER_CODE in src/core/hacks.ts.
; Assembled with SNASM68k (assembler/Assembler.exe in the abdulahmad NHL94Genesis repository):
;   Assembler.exe /p /o l. /o op- /o os- /o ow- nlcroster68k.asm,nlcroster68k.bin
; Team Roster shows page 0, the goalies, and 1-7, the lines Sc1 to PK2. This adds page 8, NLC. Its scroll limit
; ($8B16) goes from $380 to $400 and PK2's title gets its right arrow ($8D4D) in place.

SelectedPlayerIdx equ	$FFFFD5B2		;the page
tmdata		equ	$1E
LineSets	equ	6
tmlines		equ	$16A
PlayerStatMenuTxt equ	$8CBE
AdvanceStringPtr equ	$13510

; Title: jsr from DisplayPlayerList's lea PlayerStatMenuTxt,a1 / jsr AdvanceStringPtr ($8BBA). d0 = the page.
title
		cmpi.w	#8,d0
		beq.s	.nlc
		lea	(PlayerStatMenuTxt).l,a1
		jmp	(AdvanceStringPtr).l
.nlc
		lea	name(pc),a1
		rts

; Line: jsr from asl.w #3,d0 / lea tmlines(a2),a3 ($8C66). d0 = the page - 1; the game adds d0 and 1 to a3 after it.
line
		cmpi.w	#7,d0
		beq.s	.nlc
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

; Rows: jsr from cmpi.w #5,(SelectedPlayerIdx).w ($8C78). Its ble.w after it keeps all five rows, NLC's too; the penalty
; kill's pages, 6 and 7, have four.
rows
		cmpi.w	#8,(SelectedPlayerIdx).w
		beq.s	.nlc
		cmpi.w	#5,(SelectedPlayerIdx).w
.nlc
		rts

; a1 = the team's NLC line. With NLC in Edit Lines on, this is a jmp to its copy (NLC_TAIL).
get
		movea.l	tmdata(a2),a1
		adda.w	LineSets(a1),a1
		rts

name
		dc.w	$12
		dc.b	'{No Line Changes'
