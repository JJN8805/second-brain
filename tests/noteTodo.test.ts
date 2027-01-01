import { describe, expect, it } from 'vitest';
import { htmlToText } from '../src/lib/util';

const todo = '<ul data-type="taskList"><li data-checked="true" data-type="taskItem"><label><input type="checkbox" checked="checked"><span></span></label><div><p>Milk</p></div></li><li data-checked="false" data-type="taskItem"><label><input type="checkbox"><span></span></label><div><p>Eggs</p></div></li></ul>';

describe('a tick-box list inside a note', () => {
  it('its words are found by search', () => {
    expect(htmlToText(todo)).toContain('Milk');
    expect(htmlToText(todo)).toContain('Eggs');
  });
});
