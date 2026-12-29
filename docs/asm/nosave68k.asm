; NOSE4Web's option for cartridges without save memory, for NHL 94 Genesis. The source of NO_SAVE_CODE in
; src/core/hacks.ts.
; Assembled with SNASM68k (assembler/Assembler.exe in the abdulahmad NHL94Genesis repository):
;   Assembler.exe /p /o l. /o op- /o os- /o ow- nosave68k.asm,nosave68k.bin
; InitSaveRAM checks the save memory at power-on and leaves ValidSRAM negative where it does not work. With working save
; memory all the pieces do what the original does.

ValidSRAM	equ	$FFFFD458
databuffer	equ	$D076			;the $100 bytes kept in the save memory: lines, playoff, its team totals
OptNOP		equ	$FFFFD04A		;players; 0 = demo
ReadLineData	equ	$FE660
ReadLineDataEnd	equ	$FE67C			;after its jsr ReadSRAM: what it sets, movem.l (sp)+,d0-d1/a0, rts

; +0: jsr from RecordHoldersScreen's move.w #0,d0 / move.w #$1A,d1 ($FBC14). The screen reads the records without
; looking whether there are any; a team number out of range is an address error. PlayerCards ($FA07E) goes back to the
; menu when ValidSRAM is negative; so does this screen now.
records
		tst.w	(ValidSRAM).w
		bpl.s	.ok
		addq.l	#4,sp			;back to the menu
		rts
.ok
		move.w	#0,d0
		move.w	#$1A,d1
		rts

; +$14: GameSetUp's jsr ReadLineData ($F739E), before every game. EncodePW has just put the playoff in databuffer and
; the save memory; reading it back from no save memory loses it. databuffer is kept instead, and the rest done.
setup
		tst.w	(ValidSRAM).w
		bmi.s	.keep
		jmp	(ReadLineData).l
.keep
		movem.l	d0-d1/a0,-(sp)
		jmp	(ReadLineDataEnd).l

; +$2A: Begin's jsr ReadLineData ($7718), at power-on. Without save memory databuffer starts empty, not with whatever
; was read.
start
		jsr	(ReadLineData).l
		tst.w	(ValidSRAM).w
		bpl.s	.done
		movem.l	d0/a0,-(sp)
		movea.w	#databuffer,a0
		moveq	#$3F,d0
.clear
		clr.l	(a0)+
		dbf	d0,.clear
		movem.l	(sp)+,d0/a0
.done
		rts

; +$4C: jsr from FixModeOptions' tst.w (OptNOP).w / bne.w ($F78B6), a bne.s after it: equal sets User Records Off.
; Without save memory it always does: the name entry screen would print whatever was read as names, all over the screen.
options
		tst.w	(ValidSRAM).w
		bmi.s	.off
		tst.w	(OptNOP).w
		rts
.off
		cmp.w	d0,d0
		rts
