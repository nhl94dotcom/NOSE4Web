; NOSE4Web's face-off fade-in fix (NHL 94 Genesis, faceoffFadeFix). Position independent.
; Assembled with SNASM68k (assembler/Assembler.exe in the abdulahmad NHL94Genesis repository):
;   Assembler.exe /p /o l. /o op- /o os- /o ow- faceofffade68k.asm,faceofffade68k.bin
; The bytes are FACEOFF_FADE_CODE in src/core/hacks.ts.
;
; The flaw (found by Abdul Ahmad's NHL94Genesis project, mods/fadehold): after a whistle puckfaceoff2 fades the screen
; to black, sets up the face-off and starts the fade-in (palcount $18) at once, before any of the new picture has
; reached video memory, so the first frames of the fade show the last play's picture, a rink without players or tiles
; still loading. It settles the camera with 101 checkwindow calls and only then sets yleader to $3C, so through the
; fade the camera also pans, about a pixel a frame.
;
; This code takes the place of puckfaceoff2's two move.w #$18,(palcount).w ($FC56 at .time and $FCCE at
; .restorestate). It runs checkwindow on, in the black, until the camera stops (64 times at most: nobody has the puck,
; so only the view moves), then sets palcount to $20: cramfade counts it down a vertical blank at a time and fades only
; from $18, so the fade-in starts 8 vertical blanks later, on a picture already drawn and still. Anything that writes
; palcount in the meantime (a new fade, forceblack) takes over, as it would have from $18.

PALCOUNT	equ	$FFFFBD26
VPOS		equ	$FFFFBD18
HPOS		equ	$FFFFBD1C
CHECKWINDOW	equ	$AFCA
HOLD		equ	$20		; $18, the fade, plus 8 vertical blanks of black

FaceoffFade
	movem.l	d0-d7/a0-a6,-(sp)
	moveq	#63,d5
.loop	move.w	(VPOS).w,d6
	swap	d6
	move.w	(HPOS).w,d6
	jsr	(CHECKWINDOW).l
	move.w	(VPOS).w,d0
	swap	d0
	move.w	(HPOS).w,d0
	cmp.l	d0,d6
	dbeq	d5,.loop
	move.w	#HOLD,(PALCOUNT).w
	movem.l	(sp)+,d0-d7/a0-a6
	rts
