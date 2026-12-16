; NOSE4Web's matchup pictures fix (NHL 94 Genesis, matchupColourFix). Position independent.
; Assembled with SNASM68k (assembler/Assembler.exe in the abdulahmad NHL94Genesis repository):
;   Assembler.exe /p /o l. /o op- /o os- /o ow- matchupsync68k.asm,matchupsync68k.bin
; The bytes are MATCHUP_SYNC_CODE in src/core/hacks.ts.
;
; The flaw (found by Abdul Ahmad's NHL94Genesis project, mods/matchupsync): on the scouting report's matchups screen,
; DrawMatchupBitmap draws each side's 6 x 6 picture with dobitmap, which writes the map at once, sends the tiles
; (longer than a frame) and puts the colours in palfadenew only; they reach colour RAM in a later vertical blank
; (palcount $64, after both sides). So a new picture shows half loaded, in the last picture's colours: from the team
; logos to the first players, the visitors' photo in the home logo's colours.
;
; This code takes the place of DrawMatchupBitmap's jsr (dobitmap).l ($FD1B0), with dobitmap's registers:
;  1. With interrupts already off it is dobitmap, as before.
;  2. It blanks the side's box (and, for the visitors, drawn first, the home box too when the colours change), so
;     no old picture shows in the new colours.
;  3. It sends the tiles while the box is blank (dobitmap's own DecompressGraphicsPlain, dfng set as dobitmap does).
;  4. With interrupts off, it waits for a vertical blank, then runs dobitmap with "map as is" (sflags6 bit 0: the map
;     and palfadenew, no tiles) and CopyPaletteToCRAM, unless a fade is running or the screen has not faded in yet
;     (colour RAM all black). The picture shows whole, in its own colours, from the next frame.
; It returns d4 past the last tile, as dobitmap does; every other register is kept.

PRINTX		equ	$FFFFB028
PRINTY		equ	$FFFFB02A
PALCOUNT	equ	$FFFFBD26
PALFADENEW	equ	$FFFFBD28
DISFLAGS	equ	$FFFFBF78	; byte: bit 2 dfng, VBint leaves video alone
SFLAGS6		equ	$FFFFC2F8	; byte: bit 0 map as is (dobitmap sends no tiles)
DOBITMAP	equ	$1169A
COPYPAL		equ	$11044		; CopyPaletteToCRAM
ERASER		equ	$1197E
DECOMP		equ	$11738		; DecompressGraphicsPlain
VCTRL		equ	$C00004

MatchupSync
	movem.l	d0-d7/a0-a4,-(sp)	; d0 0, d1 4, d2 8, d3 12, d4 16, d5 20, d6 24, d7 28, a0 32, a1 36, a2 40
	move.w	sr,d7
	andi.w	#$0700,d7
	cmpi.w	#$0700,d7
	beq.w	.stock
; Do the colours change? The palette lines d5 picks, as dobitmap copies them, against palfadenew.
	moveq	#0,d7
	movea.l	a0,a3
	movea.w	#PALFADENEW&$FFFF,a4
	move.w	d5,d6
.p0	moveq	#$1F,d0
	lsr.w	#1,d6
	bcs.s	.p1
	bne.s	.p3
	bra.s	.p4
.p1	move.b	(a3,d0.w),d1
	cmp.b	(a4,d0.w),d1
	beq.s	.p2
	moveq	#1,d7
.p2	dbf	d0,.p1
.p3	lea	$20(a3),a3
	lea	$20(a4),a4
	bra.s	.p0
; Blank this side's box, and the home box when the visitors' colours change.
.p4	move.w	(PRINTY).w,-(sp)
	moveq	#6,d0
	moveq	#6,d1
	move.w	#$7FF,d2
	jsr	(ERASER).l
	move.w	(sp),(PRINTY).w
	tst.w	d7
	beq.s	.tiles
	cmpi.w	#$14,(PRINTX).w
	bgt.s	.tiles
	move.w	(PRINTX).w,-(sp)
	move.w	#$20,(PRINTX).w
	jsr	(ERASER).l
	move.w	(sp)+,(PRINTX).w
	move.w	(sp),(PRINTY).w
.tiles	addq.w	#2,sp
; The tiles, while the box is blank.
	move.w	d4,d6
	btst	#0,(SFLAGS6).w
	bne.s	.sync
	move.w	(DISFLAGS).w,-(sp)
	bset	#2,(DISFLAGS).w
	jsr	(DECOMP).l
	move.w	(sp)+,(DISFLAGS).w
	move.l	d4,16(sp)
; The map and the colours in one vertical blank.
.sync	move.w	sr,-(sp)
	move.w	#$2700,sr
	movea.l	#VCTRL,a3
	move.w	#$7FFF,d0
.w1	move.w	(a3),d1
	btst	#3,d1
	beq.s	.w2
	dbf	d0,.w1
.w2	move.w	#$7FFF,d0
.w3	move.w	(a3),d1
	btst	#3,d1
	bne.s	.w4
	dbf	d0,.w3
.w4	movem.l	2(sp),d0-d3
	move.w	d6,d4
	move.l	22(sp),d5
	movem.l	34(sp),a0-a2
	bset	#0,(SFLAGS6).w
	sne	-(sp)
	jsr	(DOBITMAP).l
	tst.b	(sp)+
	bne.s	.keep
	bclr	#0,(SFLAGS6).w
.keep	tst.w	(PALCOUNT).w
	bmi.s	.lit
	cmpi.w	#$64,(PALCOUNT).w
	bne.s	.done
	bra.s	.copy
; No fade running: copy the colours only once the screen has faded in. On the screen's first draw (interrupts on, the
; last screen's fade over, palcount -1) colour RAM is still all black and the screen's own fade-in comes later; a copy
; then would show the screen at full brightness at once (Match Viewer, 2026-12-15).
.lit	movea.l	#VCTRL,a3
	move.l	#$00000020,(a3)		; colour RAM read from 0
	moveq	#63,d0
	moveq	#0,d1
.rd	or.w	-4(a3),d1
	dbf	d0,.rd
	andi.w	#$0EEE,d1		; a colour RAM read gives the colour in these bits only; the rest is whatever the
	beq.s	.done			; video chip's FIFO last held (Match Viewer, second trial)
.copy	jsr	(COPYPAL).l
.done	move.w	(sp)+,sr
	movem.l	(sp)+,d0-d7/a0-a4
	rts
.stock	movem.l	(sp)+,d0-d7/a0-a4
	jmp	(DOBITMAP).l
