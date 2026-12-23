import { describe, expect, it } from 'vitest';
import { closeUnfinishedMarkdown } from '../closeUnfinishedMarkdown';

describe( 'closeUnfinishedMarkdown', () => {
	it.each( [
		[ '**Done', '**' ],
		[ 'Use `git st', '`' ],
		[ '- a\n- ***b ~~c', '~~***' ],
		[ '**Run `ls *', '`**' ],
		[ '`a\nb` and **c', '**' ],
		[ '**a:** b  \n**-5', '**' ],
		[ '| a | b |\n| - | - |\n| c | **d', '**' ],
		[ '- [ ] a\n\n- [ ] **b', '**' ],
		[ '**~$50', '**' ],
	] )( 'closes %j', ( text, closing ) => {
		expect( closeUnfinishedMarkdown( text + '\n' ) ).toBe( text + closing + '\n' );
	} );

	it.each( [
		'- Upload `**/*.csv` files\n- Then save',
		'Use `a **b` now',
		'x**2 is 4',
		'2 ** 3 is 8',
		'char **argv\nis next',
		'- Run:\n\n      ls **a',
		'it`s fine',
		'**bold *italic',
		'~~old~',
		'**重点：**文字',
		'**`wp-config.php`**ファイル',
		'Use `code``',
		'| a | b |\n| - | - |\n| **c |',
	] )( 'leaves %j alone', ( text ) => {
		expect( closeUnfinishedMarkdown( text ) ).toBe( text );
	} );
} );
