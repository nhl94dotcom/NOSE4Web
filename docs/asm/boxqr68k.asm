; NOSE4Web box-score QR code, NHL 94 and NHL '95 (68000). Position independent; NOSE4Web fills Params.
; Hook: the Player Stats loop's pad read (NHL 94: bsr.w getpzjoy / btst #7,d3; NHL '95: jsr ReadMenuJoy)
; becomes jsr Hook. C, after the game (gsp 4), on this game's stats (d7 = 0), not in a highlight (gmode
; bit 4): the box score as a QR code until a button, then ExitStatsScreen.
; Assembled with the SN assembler: Assembler.exe /p /o l. boxqr68k.asm,boxqr68k.bin (src/core/boxqr.ts BOXQR68K is
; the bytes before Params).

P_BUF	equ	0		; l RAM: 1156 codeword bytes, then 128 for palfadenew
P_GSP	equ	4		; l gsp
P_GMODE	equ	8		; l gmode
P_JOY	equ	12		; l the pad read the hook replaces
P_EXIT	equ	16		; l ExitStatsScreen
P_BLACK	equ	20		; l forceblack
P_WAIT	equ	24		; l the frame wait (MenuWaitVblank / vcountwait)
P_PAL	equ	28		; l palfadenew
P_VDPV	equ	32		; l VSCRLPM (VSPRITES +2, VmMAP1 +4, Map1col +6, VmMAP2 +8, VmMAP3 +$C, Map3col +$E)
P_HOME	equ	36		; l home team id (byte)
P_AWAY	equ	40		; l visitors' team id (byte)
P_SPEC	equ	44		; l sections: 14-byte records, type 0 ends
P_EXP	equ	48		; l GF(256) exp, 512 bytes
P_LOG	equ	52		; l GF(256) log, 256 bytes
P_GEN	equ	56		; l the generator's coefficients' logs, 26 bytes
P_REND	equ	60		; l render table: 64 words a tile
P_TILES	equ	64		; l VRAM tile numbers, 170 words (the last: the blank tile)
P_MAP	equ	68		; l plane B map words, 28 x 28
P_CAP	equ	72		; w most box-score bytes
P_GAME	equ	74		; w box game code
P_KIND	equ	76		; w 1: the hook also makes btst #7,d3 (NHL 94)
P_TCOUNT	equ	78	; w unique tiles (169)

PAYOFF	equ	472
DATAW	equ	714
ECCW	equ	26
BLOCKS	equ	17
BLKDATA	equ	42
PALSAVE	equ	1156
VDATA	equ	$C00000
VCTRL	equ	$C00004

Hook
	movea.l	Params+P_JOY(pc),a0
	jsr	(a0)
	btst	#5,d1			; C?
	beq.s	.out
	tst.w	d7			; this game's stats?
	bne.s	.out
	movea.l	Params+P_GSP(pc),a0
	cmpi.w	#4,(a0)			; game over?
	bne.s	.out
	movea.l	Params+P_GMODE(pc),a0
	btst	#4,0(a0)		; a highlight's stats swapped in? (gmhl: bit 4 of gmode's first byte, as the game tests it;
				; NOSE4Web's first version tested the second byte, 1(a0))
	bne.s	.out
	bsr.w	ShowCode
	addq.l	#4,sp
	movea.l	Params+P_EXIT(pc),a0
	jmp	(a0)
.out
	lea	Params(pc),a0
	tst.w	P_KIND(a0)
	beq.s	.ret
	btst	#7,d3
.ret
	rts

ShowCode
	movem.l	d0-d7/a0-a6,-(sp)
	lea	Params(pc),a6
	movea.l	P_BUF(a6),a5
	movea.l	P_BLACK(a6),a0
	jsr	(a0)
	lea	Params(pc),a6
	bsr.w	Collect
	bsr.w	Encode
	bsr.w	Ecc
	bsr.w	Draw
.wait
	movea.l	P_WAIT(a6),a0
	jsr	(a0)
	movea.l	P_JOY(a6),a0
	jsr	(a0)
	lea	Params(pc),a6
	andi.w	#$F0,d1			; A, B, C or Start
	beq.s	.wait
	movea.l	P_PAL(a6),a0		; palfadenew back as it was
	lea	PALSAVE(a5),a1
	moveq	#31,d0
.pal
	move.l	(a1)+,(a0)+
	dbf	d0,.pal
	movem.l	(sp)+,d0-d7/a0-a6
	rts

; ------------------------------------------------------------------------------------------- collecting
; The box score packed at a5+PAYOFF (as boxscore.ts collectBoxScore). d0 = its length.
Collect
	lea	PAYOFF(a5),a4
	move.b	#'B',(a4)+
	move.b	#'S',(a4)+
	move.b	#1,(a4)+
	moveq	#0,d6
	move.w	P_GAME(a6),d0
	bsr.w	Put
	movea.w	#$18E,a0		; the ROM's checksum word
	move.b	(a0)+,d0
	bsr.w	Put
	move.b	(a0),d0
	bsr.w	Put
	movea.l	P_HOME(a6),a0
	move.b	(a0),d0
	bsr.w	Put
	movea.l	P_AWAY(a6),a0
	move.b	(a0),d0
	bsr.w	Put
	movea.l	P_SPEC(a6),a3
.sec
	move.b	(a3),d0
	beq.w	.done
	bsr.w	Left			; d1 = bytes left
	cmpi.b	#1,d0
	bne.s	.log
	move.w	2(a3),d2		; bytes a team
	move.w	d2,d3
	add.w	d3,d3			; the section's length
	move.w	d3,d0
	addq.w	#3,d0
	add.w	d0,d0
	cmp.w	d1,d0
	bgt.w	.next
	bsr.w	Head
	movea.l	6(a3),a0
	bsr.w	Copy
	movea.l	10(a3),a0
	bsr.w	Copy
	bra.w	.next
.log
	cmpi.w	#8,d1
	blt.w	.next
	movea.l	6(a3),a0		; the count
	moveq	#0,d0
	move.w	(a0),d0
	move.w	2(a3),d2		; bytes an entry
	cmpi.b	#3,(a3)			; counted in entries?
	beq.s	.ents
	divu	d2,d0
.ents
	cmp.w	4(a3),d0		; at most
	bls.s	.most
	move.w	4(a3),d0
.most
	moveq	#0,d4
	move.w	d1,d4
	subq.w	#8,d4
	move.w	d2,d5
	add.w	d5,d5
	divu	d5,d4			; entries with room
	cmp.w	d4,d0
	bls.s	.room
	move.w	d4,d0
.room
	move.w	d0,d4			; entries
	mulu	d2,d0
	move.w	d0,d2			; their bytes
	move.w	d0,d3
	addq.w	#1,d3			; the section's length
	bsr.w	Head
	move.b	d4,d0
	bsr.w	Put
	movea.l	10(a3),a0
	bsr.w	Copy
.next
	lea	14(a3),a3
	bra.w	.sec
.done
	tst.w	d6
	beq.s	.end
	clr.b	(a4)+
	move.b	d6,(a4)+
.end
	move.l	a4,d0
	sub.l	a5,d0
	subi.w	#PAYOFF,d0
	rts

; Tag and length d3.
Head
	move.b	1(a3),d0
	bsr.s	Put
	move.w	d3,d0
	lsr.w	#8,d0
	bsr.s	Put
	move.b	d3,d0
	bra.s	Put

; d2 bytes from a0.
Copy
	move.w	d2,d5
	beq.s	.r
	subq.w	#1,d5
.l
	move.b	(a0)+,d0
	bsr.s	Put
	dbf	d5,.l
.r
	rts

; d1 = bytes left once a pending run is written, less a margin of 2.
Left
	move.l	a4,d1
	sub.l	a5,d1
	subi.w	#PAYOFF,d1
	neg.w	d1
	add.w	P_CAP(a6),d1
	subq.w	#4,d1
	rts

; Put d0.b, packing runs of zeros (d6 the run not yet written).
Put
	tst.b	d0
	bne.s	.nz
	addq.w	#1,d6
	cmpi.w	#255,d6
	bne.s	.r
	clr.b	(a4)+
	move.b	d6,(a4)+
	moveq	#0,d6
.r
	rts
.nz
	tst.w	d6
	beq.s	.lit
	clr.b	(a4)+
	move.b	d6,(a4)+
	moveq	#0,d6
.lit
	move.b	d0,(a4)+
	rts

; -------------------------------------------------------------------------------------------- encoding
; The data codewords at a5: alphanumeric mode, NOSE4WEB: and the box score in base45 (d0 bytes at a5+PAYOFF),
; the terminator, then $EC $11. The writing stays behind the reading.
Encode
	move.w	d0,d3
	lea	PAYOFF(a5),a3
	movea.l	a5,a4
	moveq	#0,d4			; bits in d5 not yet written
	moveq	#0,d5
	moveq	#0,d7			; bits written
	moveq	#-1,d6			; a character waiting for its pair: none
	moveq	#2,d0
	moveq	#4,d1
	bsr.w	PutBits
	move.w	d3,d0			; characters: 9 + 3 for 2 bytes, 2 for a last one
	lsr.w	#1,d0
	mulu	#3,d0
	btst	#0,d3
	beq.s	.even
	addq.w	#2,d0
.even
	addi.w	#9,d0
	moveq	#11,d1
	bsr.w	PutBits
	lea	Prefix(pc),a2
.prefix
	moveq	#0,d0
	move.b	(a2)+,d0
	bmi.s	.pairs
	bsr.w	Char
	bra.s	.prefix
.pairs
	cmpi.w	#2,d3
	blt.s	.tail
	moveq	#0,d0
	move.b	(a3)+,d0
	lsl.w	#8,d0
	move.b	(a3)+,d0
	subq.w	#2,d3
	divu	#45,d0
	move.l	d0,-(sp)
	swap	d0
	bsr.w	Char			; n % 45
	move.l	(sp)+,d0
	andi.l	#$FFFF,d0
	divu	#45,d0
	move.l	d0,-(sp)
	swap	d0
	bsr.w	Char			; n / 45 % 45
	move.l	(sp)+,d0
	bsr.w	Char			; n / 2025
	bra.s	.pairs
.tail
	tst.w	d3
	beq.s	.chars
	moveq	#0,d0
	move.b	(a3)+,d0
	divu	#45,d0
	move.l	d0,-(sp)
	swap	d0
	bsr.w	Char
	move.l	(sp)+,d0
	bsr.w	Char
.chars
	tst.w	d6
	bmi.s	.term
	move.w	d6,d0
	moveq	#6,d1
	bsr.w	PutBits
.term
	move.w	#DATAW*8,d1
	sub.w	d7,d1
	cmpi.w	#4,d1
	ble.s	.t4
	moveq	#4,d1
.t4
	tst.w	d1
	beq.s	.byte
	moveq	#0,d0
	bsr.w	PutBits
.byte
	move.w	d4,d1
	beq.s	.fill
	neg.w	d1
	addq.w	#8,d1
	moveq	#0,d0
	bsr.w	PutBits
.fill
	move.b	#$EC,d0
	move.l	a4,d1
	sub.l	a5,d1
.f
	cmpi.w	#DATAW,d1
	bge.s	.r
	move.b	d0,(a4)+
	eori.b	#$EC^$11,d0
	addq.w	#1,d1
	bra.s	.f
.r
	rts

; A character d0.w (0-44): kept until its pair, then the pair as 11 bits.
Char
	tst.w	d6
	bpl.s	.pair
	move.w	d0,d6
	rts
.pair
	move.w	d6,d1
	mulu	#45,d1
	add.w	d1,d0
	moveq	#-1,d6
	moveq	#11,d1
; d1 bits (1-11) of d0 to the codewords.
PutBits
	andi.l	#$FFFF,d0
	lsl.l	d1,d5
	or.l	d0,d5
	add.w	d1,d4
	add.w	d1,d7
.f
	cmpi.w	#8,d4
	blt.s	.r
	subq.w	#8,d4
	move.l	d5,d2
	lsr.l	d4,d2
	move.b	d2,(a4)+
	bra.s	.f
.r
	rts

Prefix
	dc.b	23,24,28,14,4,32,14,11,44,-1	; NOSE4WEB:
	even

; ---------------------------------------------------------------------------------- error correction
; Each block's 26 error-correction codewords after the data codewords.
Ecc
	movea.l	P_EXP(a6),a1
	movea.l	P_LOG(a6),a2
	movea.l	P_GEN(a6),a3
	movea.l	a5,a0
	lea	DATAW(a5),a4
	moveq	#BLOCKS-1,d7
.block
	moveq	#ECCW-1,d0
.clear
	clr.b	(a4,d0.w)
	dbf	d0,.clear
	moveq	#BLKDATA-1,d6
.byte
	moveq	#0,d1
	move.b	(a0)+,d1
	move.b	(a4),d2
	eor.b	d2,d1			; the factor
	moveq	#0,d3
.shift
	move.b	1(a4,d3.w),(a4,d3.w)
	addq.w	#1,d3
	cmpi.w	#ECCW-1,d3
	blt.s	.shift
	clr.b	(a4,d3.w)
	tst.b	d1
	beq.s	.next
	moveq	#0,d2
	move.b	(a2,d1.w),d2		; its log
	moveq	#ECCW-1,d3
.mul
	moveq	#0,d4
	move.b	(a3,d3.w),d4
	add.w	d2,d4
	move.b	(a1,d4.w),d5
	eor.b	d5,(a4,d3.w)
	dbf	d3,.mul
.next
	dbf	d6,.byte
	lea	ECCW(a4),a4
	dbf	d7,.block
	rts

; ------------------------------------------------------------------------------------------- drawing
; The tiles (four images a tile, one a bit of each pixel, each shown by its own palette line), the maps
; (plane B the code, plane A and the window blank), no scroll, the palette.
Draw
	movea.l	P_PAL(a6),a0		; palfadenew kept
	lea	PALSAVE(a5),a1
	moveq	#31,d0
.save
	move.l	(a0)+,(a1)+
	dbf	d0,.save
	move.w	sr,-(sp)
	move.w	#$2700,sr
	lea	VDATA,a2
	move.w	#$8F02,4(a2)		; auto-increment 2
	movea.l	P_REND(a6),a1
	movea.l	P_TILES(a6),a3
	move.w	P_TCOUNT(a6),d7
	subq.w	#1,d7
.tile
	move.w	(a3)+,d0
	bsr.w	VramTile
	moveq	#3,d6			; module rows
.row
	moveq	#0,d3
	moveq	#3,d5			; module columns
.col
	moveq	#0,d4			; the pixel: bit k from image k
	bsr.w	Bit
	or.w	d0,d4
	bsr.w	Bit
	add.w	d0,d0
	or.w	d0,d4
	bsr.w	Bit
	lsl.w	#2,d0
	or.w	d0,d4
	bsr.w	Bit
	lsl.w	#3,d0
	or.w	d0,d4
	move.w	d4,d0
	lsl.w	#4,d0
	or.w	d0,d4			; two pixels
	lsl.l	#8,d3
	or.b	d4,d3
	dbf	d5,.col
	move.l	d3,(a2)			; two pixel rows
	move.l	d3,(a2)
	dbf	d6,.row
	dbf	d7,.tile
	move.w	(a3),d0			; the blank tile
	bsr.w	VramTile
	moveq	#7,d0
.blank
	clr.l	(a2)
	dbf	d0,.blank
	; Maps: 28 rows of 40 cells.
	movea.l	P_VDPV(a6),a4
	move.w	(a3),d2			; blank cell
	move.w	4(a4),d0		; plane A
	move.w	6(a4),d1
	suba.l	a1,a1
	bsr.w	Map
	move.w	$C(a4),d0		; window
	move.w	$E(a4),d1
	bsr.w	Map
	move.w	8(a4),d0		; plane B
	move.w	6(a4),d1
	movea.l	P_MAP(a6),a1
	bsr.w	Map
	moveq	#0,d0			; no scroll (SetupScreen put the table at 0)
	bsr.w	VramAt
	clr.l	(a2)
	move.l	#$40000010,4(a2)
	clr.l	(a2)
	; Palette: line k colour v black where bit k of v is set, else white; backdrop colour 0.
	movea.l	P_PAL(a6),a0
	move.l	#$C0000000,4(a2)
	moveq	#0,d1			; line
.line
	moveq	#0,d2			; colour
.colour
	move.w	#$EEE,d0
	btst	d1,d2
	beq.s	.white
	moveq	#0,d0
.white
	move.w	d0,(a2)
	move.w	d0,(a0)+
	addq.w	#1,d2
	cmpi.w	#16,d2
	blt.s	.colour
	addq.w	#1,d1
	cmpi.w	#4,d1
	blt.s	.line
	move.w	#$8700,4(a2)
	move.w	(sp)+,sr
	rts

; Map at VRAM d0, 2^d1 cells a row: 28 rows of 40 cells, a1 = 0 all blank (d2), else 6 blank, 28 from a1, 6 blank.
Map
	moveq	#0,d3			; row
.row
	move.w	d3,d4
	lsl.w	d1,d4
	add.w	d4,d4
	move.l	d0,-(sp)
	add.w	d4,d0
	bsr.s	VramAt
	move.l	(sp)+,d0
	moveq	#0,d4			; column
.cell
	move.w	d2,d5
	cmpa.w	#0,a1
	beq.s	.put
	cmpi.w	#6,d4
	blt.s	.put
	cmpi.w	#34,d4
	bge.s	.put
	move.w	(a1)+,d5
.put
	move.w	d5,(a2)
	addq.w	#1,d4
	cmpi.w	#40,d4
	blt.s	.cell
	addq.w	#1,d3
	cmpi.w	#28,d3
	blt.s	.row
	rts

; VRAM write at d0.w (a tile number times 32 for VramTile).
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

; The next module from the render table (a1): d0 = 1 black, 0 white.
Bit
	move.w	(a1)+,d0
	bmi.s	.fixed
	move.w	d0,d2
	andi.w	#$3FFF,d2
	moveq	#7,d1
	and.w	d2,d1
	lsr.w	#3,d2
	move.b	(a5,d2.w),d2
	lsr.b	d1,d2
	andi.w	#1,d2
	btst	#14,d0
	beq.s	.plain
	eori.w	#1,d2
.plain
	move.w	d2,d0
	rts
.fixed
	andi.w	#1,d0
	rts

	even
Params
	dcb.b	80,0
