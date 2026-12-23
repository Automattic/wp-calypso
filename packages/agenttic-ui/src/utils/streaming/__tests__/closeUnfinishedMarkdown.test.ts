import { describe, expect, it } from 'vitest';
import { closeUnfinishedMarkdown } from '../closeUnfinishedMarkdown';

describe( 'closeUnfinishedMarkdown', () => {
	it.each( [
		[ '**Done', '**' ],
		[ 'Use `git st', '`' ],
		[ '- a\n- ***b ~~c', '~~***' ],
		[ '**Run `ls *', '`**' ],
		[ '`a\nb` and **c', '**' ],
		[ '| a | b |\n| - | - |\n| c | **d', '**' ],
	] )( 'closes %j', ( text, closing ) => {
		expect( closeUnfinishedMarkdown( text + '\n' ) ).toBe( text + closing + '\n' );
	} );

	it.each( [
		'- Upload `**/*.csv` files\n- Then save',
		'Use `a **b` now',
		'src/** and test/**: both',
		'x**2 or 2 ** 3',
		'char **argv\nis next',
		'- Run:\n\n      ls **a',
		'it`s `` fine',
		'**bold *italic',
		'~~old~',
	] )( 'leaves %j alone', ( text ) => {
		expect( closeUnfinishedMarkdown( text ) ).toBe( text );
	} );
} );
