; NOSE4Web box-score QR code, the SNES (65816; retail, the 2 MB builds and the SA-1 builds, whose stats screens run
; on the SNES CPU). The same steps as docs/asm/boxqr68k.asm, the same buffer layout and tables (src/core/boxqr.ts).
; Assembled with asar at two places (boxqr.ts takes the differences as the words and banks to move); NOSE4Web puts
; in the trampolines' jml targets, fills Params and adds the tables after Tables.
;
; Hook: PlayerStatsScreen_loop's jsl ProcessInputWithRepeat becomes jsl Hook. X pressed on the game-over menu's
; Player Stats (gsp 4, not a highlight's stats: gmode bit $10 clear): forceblack (BlankScreen: IRQ off, hooks cleared, HDMA off, forced blank), the code drawn
; on BG1 alone (its map at 0, its characters at $2000 words, as SetupScreen has them), ScreenOn, then B, Y, A, X or
; Start leaves through PlayerStatsScreen_exit, and the pause menu's ExitStatsScreen puts the rink back.

arch 65816
lorom

!BUF = $2780			; bank $7F (Match Viewer: $7F:2780-$74FF is the stats page's scratch)
!PAYOFF = 472
!DATAW = 714
!BLOCKS = 17
!BLKDATA = 42
!CHARW = $2000			; BG1 characters (VRAM words)
!TILES = 169
!V = $2D00			; variables, bank $7F
!W = !V+0			; write address
!RUN = !V+2			; zeros not yet written
!SEC = !V+4			; spec record offset
!LEN = !V+6
!CNT = !V+8
!SRCL = !V+10
!SRCB = !V+12
!ENT = !V+14
!TMP = !V+16
!R = !V+18			; read address
!REM = !V+20			; box-score bytes left to read
!PEND = !V+22			; a character waiting for its pair, $FFFF none
!CUR = !V+24			; bits not yet a whole codeword
!NB = !V+26
!BITS = !V+28
!VAL = !V+30
!NBITS = !V+32
!BLK = !V+34
!DB = !V+36
!FLOG = !V+38
!J = !V+40
!TILE = !V+42
!MROW = !V+44
!MCOL = !V+46
!RI = !V+48			; render table offset (bytes)
!FAC = !V+50
!CH = !V+52
!PL = !V+56			; 4 plane accumulators, words
!ST = !V+64			; 16 bytes: the tile's plane bytes, 4 a module row

; Params (filled by NOSE4Web)
!P_GSP = 0			; w gsp's address in bank 0
!P_D1 = 2			; w d1's place on the direct page (new presses)
!P_HOME = 4			; l home team id
!P_AWAY = 8			; l visitors' team id
!P_CAP = 12			; w most box-score bytes
!P_GAME = 14			; w box game code
!P_OPEN = 16			; w the button that opens the code (X: $0040)
!P_GMODE = 18			; w gmode's address in bank 0 (bit $10: a highlight's stats)

; The tables NOSE4Web adds after the code.
!EXP = Tables			; GF(256) exp, 512 bytes
!LOG = Tables+512		; log, 256
!GEN = Tables+768		; the generator's logs, 26 (+6)
!MAP = Tables+800		; BG1 map, 28 rows of 32 words
!REND = Tables+2592		; render table, 64 words a tile
!SPEC = Tables+24224		; sections: 14-byte records, type 0 ends

if not(defined("ORG"))
	!ORG = $808000
endif
org !ORG
T_PIWR:	jml $000000
T_WAIT:	jml $000000
T_PADS:	jml $000000
T_JOY:	jml $000000
T_BLACK:	jml $000000
T_ON:	jml $000000
T_EXIT:	jml $000000
Params:	db 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0

Hook:
	jsl T_PIWR
	php
	rep #$30
	pha
	phx
	tdc			; d1 on the game's direct page (0; $3000 in the SA-1 builds)
	clc
	adc.l Params+!P_D1
	tax
	lda.l $000000,x
	and.l Params+!P_OPEN
	beq .out
	lda.l Params+!P_GSP
	tax
	lda.l $000000,x
	cmp.w #$0004
	bne .out
	lda.l Params+!P_GMODE
	tax
	lda.l $000000,x
	and.w #$0010		; a highlight's stats in RAM?
	bne .out
	plx
	pla
	plp
	jsl ShowCode
	rep #$30
	pla			; our return address: 2 bytes, then its bank
	sep #$20
	pla
	rep #$20
	jml T_EXIT
.out
	plx
	pla
	plp
	rtl

ShowCode:
	php
	rep #$30
	phb
	jsl T_BLACK
	rep #$30
	pea.w $7F7F
	plb
	plb
	jsr Collect
	jsr Encode
	jsr Ecc
	jsr Draw
	plb
	phb
	jsl T_ON
.wait
	jsl T_WAIT
	jsl T_PADS
	jsl T_JOY
	rep #$30
	tdc
	clc
	adc.l Params+!P_D1
	tax
	lda.l $000000,x
	and.w #$D0C0		; B, Y, Start, A, X
	beq .wait
	plb
	plp
	rtl

; ------------------------------------------------------------------------------------------- collecting
; The box score packed at BUF+PAYOFF (as boxscore.ts collectBoxScore). DBR $7F. A = its length.
Collect:
	lda.w #!BUF+!PAYOFF
	sta.w !W
	stz.w !RUN
	lda.w #$0042		; B
	jsr Emit
	lda.w #$0053		; S
	jsr Emit
	lda.w #$0001
	jsr Emit
	lda.l Params+!P_GAME
	jsr Put
	lda.l $00FFDF		; the ROM's checksum, high byte first
	jsr Put
	lda.l $00FFDE
	jsr Put
	lda.l Params+!P_HOME
	sta.w !SRCL
	lda.l Params+!P_HOME+2
	sta.w !SRCB
	jsr ReadSrc
	jsr Put
	lda.l Params+!P_AWAY
	sta.w !SRCL
	lda.l Params+!P_AWAY+2
	sta.w !SRCB
	jsr ReadSrc
	jsr Put
	stz.w !SEC
.sec
	ldx.w !SEC
	lda.l !SPEC,x
	and.w #$00FF
	bne +
	jmp .done
+
	sta.w !TMP		; type
	jsr Left
	sta.w !J		; bytes left
	ldx.w !SEC
	lda.w !TMP
	cmp.w #$0001
	bne .log
	lda.l !SPEC+2,x		; bytes a team
	sta.w !LEN
	asl a
	sta.w !CNT		; the section's length
	clc
	adc.w #$0003
	asl a
	cmp.w !J
	beq +
	bcc +
	jmp .next
+
	jsr Head
	ldx.w !SEC
	lda.l !SPEC+6,x
	sta.w !SRCL
	lda.l !SPEC+8,x
	sta.w !SRCB
	jsr Copy
	ldx.w !SEC
	lda.l !SPEC+10,x
	sta.w !SRCL
	lda.l !SPEC+12,x
	sta.w !SRCB
	jsr Copy
	jmp .next
.log
	lda.w !J
	cmp.w #$0008
	bcs +
	jmp .next
+
	lda.l !SPEC+6,x		; the count
	sta.w !SRCL
	lda.l !SPEC+8,x
	sta.w !SRCB
	jsr ReadWord
	sta.w !ENT
	ldx.w !SEC
	lda.l !SPEC+2,x		; bytes an entry
	sta.w !LEN
	lda.w !TMP
	cmp.w #$0003		; counted in entries?
	beq .ents
	lda.w !ENT		; bytes / entry
	ldy.w #$0000
-
	cmp.w !LEN
	bcc +
	sec
	sbc.w !LEN
	iny
	bra -
+
	sty.w !ENT
.ents
	ldx.w !SEC
	lda.l !SPEC+4,x		; at most
	cmp.w !ENT
	bcs +
	sta.w !ENT
+
	lda.w !LEN		; entries with room: (left - 8) / (2 x entry)
	asl a
	sta.w !CNT
	lda.w !J
	sec
	sbc.w #$0008
	ldy.w #$0000
-
	cmp.w !CNT
	bcc +
	sec
	sbc.w !CNT
	iny
	bra -
+
	cpy.w !ENT
	bcs +
	sty.w !ENT
+
	lda.w #$0000		; their bytes
	ldy.w !ENT
	beq +
-
	clc
	adc.w !LEN
	dey
	bne -
+
	sta.w !LEN
	inc a
	sta.w !CNT		; the section's length
	jsr Head
	lda.w !ENT
	jsr Put
	ldx.w !SEC
	lda.l !SPEC+10,x
	sta.w !SRCL
	lda.l !SPEC+12,x
	sta.w !SRCB
	jsr Copy
.next
	lda.w !SEC
	clc
	adc.w #14
	sta.w !SEC
	jmp .sec
.done
	lda.w !RUN
	beq +
	jsr Flush
+
	lda.w !W
	sec
	sbc.w #!BUF+!PAYOFF
	rts

; The tag (spec record SEC) and the length CNT.
Head:
	ldx.w !SEC
	lda.l !SPEC+1,x
	jsr Put
	lda.w !CNT
	xba
	jsr Put
	lda.w !CNT
	jmp Put

; LEN bytes from SRCB:SRCL.
Copy:
	lda.w !LEN
	beq .r
	sta.w !TMP
.l
	jsr ReadSrc
	jsr Put
	inc.w !SRCL
	dec.w !TMP
	bne .l
.r
	rts

; A = the byte (ReadSrc) or word (ReadWord) at SRCB:SRCL. DBR $7F before and after.
ReadSrc:
	jsr ReadWord
	and.w #$00FF
	rts
ReadWord:
	ldy.w !SRCL
	phb
	sep #$20
	lda.w !SRCB
	pha
	plb
	rep #$20
	lda.w $0000,y
	plb
	rts

; A = bytes left once a pending run is written, less a margin of 2.
Left:
	lda.l Params+!P_CAP
	clc
	adc.w #!BUF+!PAYOFF
	sec
	sbc.w !W
	sec
	sbc.w #$0004
	rts

; Puts A's low byte, packing runs of zeros.
Put:
	and.w #$00FF
	bne .nz
	inc.w !RUN
	lda.w !RUN
	cmp.w #$00FF
	bne .r
	jsr Flush
.r
	rts
.nz
	pha
	lda.w !RUN
	beq .lit
	jsr Flush
.lit
	pla
	jmp Emit
Flush:
	lda.w #$0000
	jsr Emit
	lda.w !RUN
	stz.w !RUN
Emit:
	phx
	ldx.w !W
	sep #$20
	sta.w $0000,x
	rep #$20
	inx
	stx.w !W
	plx
	rts

; -------------------------------------------------------------------------------------------- encoding
; The data codewords from BUF: alphanumeric mode, NOSE4WEB: and the box score in base45 (A bytes at
; BUF+PAYOFF), the terminator, then $EC $11. The writing stays behind the reading.
Encode:
	sta.w !REM
	lda.w #!BUF+!PAYOFF
	sta.w !R
	lda.w #!BUF
	sta.w !W
	stz.w !CUR
	stz.w !NB
	stz.w !BITS
	lda.w #$FFFF
	sta.w !PEND
	lda.w #$0002
	ldy.w #$0004
	jsr PutBits
	lda.w !REM		; characters: 9 + 3 for 2 bytes, 2 for a last one
	lsr a
	sta.w !TMP
	asl a
	clc
	adc.w !TMP
	sta.w !TMP
	lda.w !REM
	and.w #$0001
	beq +
	lda.w !TMP
	clc
	adc.w #$0002
	sta.w !TMP
+
	lda.w !TMP
	clc
	adc.w #$0009
	ldy.w #$000B
	jsr PutBits
	ldx.w #$0000
.prefix
	lda.l Prefix,x
	and.w #$00FF
	cmp.w #$00FF
	beq .pairs
	phx
	jsr Char
	plx
	inx
	bra .prefix
.pairs
	lda.w !REM
	cmp.w #$0002
	bcc .tail
	ldx.w !R
	lda.w $0000,x
	xba			; n = first << 8 | second
	inx
	inx
	stx.w !R
	dec.w !REM
	dec.w !REM
	jsr Div45
	pha
	lda.w !TMP
	jsr Char		; n % 45
	pla
	jsr Div45
	pha
	lda.w !TMP
	jsr Char		; n / 45 % 45
	pla
	jsr Char		; n / 2025
	bra .pairs
.tail
	lda.w !REM
	beq .chars
	ldx.w !R
	lda.w $0000,x
	and.w #$00FF
	jsr Div45
	pha
	lda.w !TMP
	jsr Char
	pla
	jsr Char
.chars
	lda.w !PEND
	bmi .term
	ldy.w #$0006
	jsr PutBits
.term
	lda.w #!DATAW*8
	sec
	sbc.w !BITS
	cmp.w #$0005
	bcc +
	lda.w #$0004
+
	tay
	beq .byte
	lda.w #$0000
	jsr PutBits
.byte
	lda.w !NB
	beq .fill
	lda.w #$0008
	sec
	sbc.w !NB
	tay
	lda.w #$0000
	jsr PutBits
.fill
	lda.w #$00EC
	sta.w !TMP
-
	lda.w !W
	cmp.w #!BUF+!DATAW
	bcs +
	lda.w !TMP
	jsr Emit
	lda.w !TMP
	eor.w #$00EC^$0011
	sta.w !TMP
	bra -
+
	rts

; A = A / 45, TMP = A % 45 (the SNES CPU's divider).
Div45:
	sta.l $004204
	sep #$20
	lda.b #45
	sta.l $004206
	rep #$20
	nop
	nop
	nop
	nop
	nop
	nop
	nop
	nop
	lda.l $004216
	sta.w !TMP
	lda.l $004214
	rts

; A character A (0-44): kept until its pair, then the pair as 11 bits.
Char:
	ldx.w !PEND
	bpl .pair
	sta.w !PEND
	rts
.pair
	sta.w !CH
	lda.w !PEND		; x 45 = x 32 + x 8 + x 4 + x
	asl a
	asl a
	sta.w !VAL
	asl a
	sta.w !NBITS
	asl a
	asl a
	clc
	adc.w !NBITS
	adc.w !VAL
	adc.w !PEND
	adc.w !CH
	pha
	lda.w #$FFFF
	sta.w !PEND
	pla
	ldy.w #$000B
; Y bits (1-11) of A to the codewords.
PutBits:
	sta.w !VAL
	sty.w !NBITS
.l
	lda.w !NBITS
	beq .r
	dec a
	sta.w !NBITS
	tay
	lda.w !VAL
	cpy.w #$0000
	beq +
-
	lsr a
	dey
	bne -
+
	and.w #$0001
	sta.w !J
	lda.w !CUR
	asl a
	ora.w !J
	sta.w !CUR
	inc.w !BITS
	inc.w !NB
	lda.w !NB
	cmp.w #$0008
	bne .l
	stz.w !NB
	lda.w !CUR
	jsr Emit
	stz.w !CUR
	bra .l
.r
	rts

Prefix:
	db 23,24,28,14,4,32,14,11,44,$FF	; NOSE4WEB:

; ---------------------------------------------------------------------------------- error correction
; Each block's 26 error-correction codewords after the data codewords.
Ecc:
	lda.w #!BUF
	sta.w !R
	lda.w #!BUF+!DATAW
	sta.w !W
	lda.w #!BLOCKS
	sta.w !BLK
.block
	ldx.w !W
	ldy.w #26
	sep #$20
-
	stz.w $0000,x
	inx
	dey
	bne -
	rep #$20
	lda.w #!BLKDATA
	sta.w !DB
.byte
	ldx.w !R
	lda.w $0000,x
	inx
	stx.w !R
	ldx.w !W
	eor.w $0000,x
	and.w #$00FF
	sta.w !FAC		; the factor
	ldy.w #25
	sep #$20
-
	lda.w $0001,x
	sta.w $0000,x
	inx
	dey
	bne -
	stz.w $0000,x
	rep #$20
	lda.w !FAC
	beq .next
	tax
	lda.l !LOG,x
	and.w #$00FF
	sta.w !FLOG
	ldy.w #$0000
-
	tyx
	lda.l !GEN,x
	and.w #$00FF
	clc
	adc.w !FLOG
	tax
	lda.l !EXP,x
	and.w #$00FF
	sta.w !VAL
	tya
	clc
	adc.w !W
	tax
	sep #$20
	lda.w $0000,x
	eor.w !VAL
	sta.w $0000,x
	rep #$20
	iny
	cpy.w #26
	bne -
.next
	dec.w !DB
	bne .byte
	lda.w !W
	clc
	adc.w #26
	sta.w !W
	dec.w !BLK
	beq +
	jmp .block
+
	rts

; ------------------------------------------------------------------------------------------- drawing
; BG1 alone, mode 1, no scroll, no windows or colour maths; the tiles (four images a tile, one a bitplane each,
; each shown by its own palette), the map, the palettes. DBR $7F; the screen is forced blank.
Draw:
	sep #$20
	lda.b #$80
	sta.l $002115		; VRAM: step after the high byte
	lda.b #$01
	sta.l $002105		; mode 1
	sta.l $00212C		; main screen: BG1
	lda.b #$00
	sta.l $002107		; BG1 map at 0, 32 x 32
	sta.l $00212D
	sta.l $00212E
	sta.l $00212F
	sta.l $002123
	sta.l $002124
	sta.l $002125
	sta.l $002130
	sta.l $002131
	sta.l $002106
	sta.l $002133
	sta.l $00210D		; BG1 scroll 0, the top line the map's first
	sta.l $00210D
	lda.b #$FF
	sta.l $00210E
	lda.b #$00
	sta.l $00210E
	lda.b #$12
	sta.l $00210B		; BG1 characters at $2000 words
	rep #$20
	lda.w #!CHARW
	sta.l $002116
	stz.w !RI
	stz.w !TILE
.tile
	stz.w !MROW
.row
	stz.w !PL
	stz.w !PL+2
	stz.w !PL+4
	stz.w !PL+6
	lda.w #$0004
	sta.w !MCOL
.col
	ldy.w #$0000
.k
	jsr Bit
	pha
	tya
	asl a
	tax
	lda.w !PL,x
	asl a
	asl a
	sta.w !PL,x
	pla
	beq +
	lda.w !PL,x
	ora.w #$0003
	sta.w !PL,x
+
	iny
	cpy.w #$0004
	bne .k
	dec.w !MCOL
	bne .col
	lda.w !MROW
	asl a
	asl a
	tax
	sep #$20
	lda.w !PL
	sta.w !ST,x
	lda.w !PL+2
	sta.w !ST+1,x
	lda.w !PL+4
	sta.w !ST+2,x
	lda.w !PL+6
	sta.w !ST+3,x
	rep #$20
	inc.w !MROW
	lda.w !MROW
	cmp.w #$0004
	bne .row
	ldx.w #$0000		; pixel rows 0-7, planes 0 and 1
-
	lda.w !ST,x
	sta.l $002118
	sta.l $002118
	inx
	inx
	inx
	inx
	cpx.w #16
	bne -
	ldx.w #$0002		; then planes 2 and 3
-
	lda.w !ST,x
	sta.l $002118
	sta.l $002118
	inx
	inx
	inx
	inx
	cpx.w #18
	bne -
	inc.w !TILE
	lda.w !TILE
	cmp.w #!TILES
	beq +
	jmp .tile
+
	ldx.w #16		; the blank tile
	lda.w #$0000
-
	sta.l $002118
	dex
	bne -
	lda.w #$0000		; the map
	sta.l $002116
	ldx.w #$0000
-
	lda.l !MAP,x
	sta.l $002118
	inx
	inx
	cpx.w #28*64
	bne -
	sep #$20		; palettes 0-3: colour v black where bit k of v is set, else white
	lda.b #$00
	sta.l $002121
	rep #$20
	ldx.w #$0000
.colour
	txa
	and.w #$000F
	sta.w !TMP
	txa
	lsr a
	lsr a
	lsr a
	lsr a
	tay
	lda.w !TMP
	cpy.w #$0000
	beq +
-
	lsr a
	dey
	bne -
+
	and.w #$0001
	beq .white
	lda.w #$0000
	bra .put
.white
	lda.w #$7FFF
.put
	sep #$20
	sta.l $002122
	xba
	sta.l $002122
	rep #$20
	inx
	cpx.w #64
	bne .colour
	rts

; The next module from the render table: A = 1 black, 0 white (Z from it). Keeps Y.
Bit:
	ldx.w !RI
	lda.l !REND,x
	inx
	inx
	stx.w !RI
	and.w #$FFFF		; the entry's flags (inx set them from X)
	bmi .fixed
	sta.w !VAL
	and.w #$3FFF
	lsr a
	lsr a
	lsr a
	tax
	lda.w !BUF,x
	sta.w !TMP
	lda.w !VAL
	and.w #$0007
	tax
	lda.w !TMP
	cpx.w #$0000
	beq +
-
	lsr a
	dex
	bne -
+
	and.w #$0001
	pha
	lda.w !VAL
	and.w #$4000
	beq +
	pla
	eor.w #$0001
	rts
+
	pla
	rts
.fixed
	and.w #$0001
	rts

Tables:
