import { NotionValidationError } from '../validation';

// ---------------------------------------------------------------------------
// Filter value types
// ---------------------------------------------------------------------------

/** A complete filter condition ready to pass to `dataSources.query()`. */
type FilterCondition = Record<string, unknown>;

/**
 * Assert that an option filter value is a name, or an array with at least one name.
 * The `select`, `multi_select`, and `status` operators that compare option names
 * accept an array. A positive operator (`equals`, `contains`, `group_equals`) matches when the
 * value equals one of the names. A negative operator (`does_not_equal`, `does_not_contain`,
 * `group_does_not_equal`) matches when the value equals none of the names.
 *
 * @throws {NotionValidationError} If `value` is an empty array.
 */
function assertOptionFilterValue(value: string | string[], label: string): void {
  if (Array.isArray(value) && value.length === 0) {
    throw new NotionValidationError(`${label} requires at least one name.`);
  }
}

// ---------------------------------------------------------------------------
// Property filter builders
// ---------------------------------------------------------------------------

/** Operators common to text-like properties (title, rich_text, url, email, phone_number). */
class TextFilter {
  constructor(
    private readonly property: string,
    private readonly propertyType: string,
    private readonly isFormula = false,
  ) {}

  private build(condition: Record<string, unknown>): FilterCondition {
    if (this.isFormula) {
      return { property: this.property, formula: { string: condition } };
    }
    return { property: this.property, [this.propertyType]: condition };
  }

  equals(value: string): FilterCondition {
    return this.build({ equals: value });
  }

  doesNotEqual(value: string): FilterCondition {
    return this.build({ does_not_equal: value });
  }

  contains(value: string): FilterCondition {
    return this.build({ contains: value });
  }

  doesNotContain(value: string): FilterCondition {
    return this.build({ does_not_contain: value });
  }

  startsWith(value: string): FilterCondition {
    return this.build({ starts_with: value });
  }

  endsWith(value: string): FilterCondition {
    return this.build({ ends_with: value });
  }

  isEmpty(): FilterCondition {
    return this.build({ is_empty: true });
  }

  isNotEmpty(): FilterCondition {
    return this.build({ is_not_empty: true });
  }
}

/** Operators for number properties. */
class NumberFilter {
  constructor(
    private readonly property: string,
    private readonly isFormula = false,
  ) {}

  private build(condition: Record<string, unknown>): FilterCondition {
    if (this.isFormula) {
      return { property: this.property, formula: { number: condition } };
    }
    return { property: this.property, number: condition };
  }

  equals(value: number): FilterCondition {
    return this.build({ equals: value });
  }

  doesNotEqual(value: number): FilterCondition {
    return this.build({ does_not_equal: value });
  }

  greaterThan(value: number): FilterCondition {
    return this.build({ greater_than: value });
  }

  greaterThanOrEqualTo(value: number): FilterCondition {
    return this.build({ greater_than_or_equal_to: value });
  }

  lessThan(value: number): FilterCondition {
    return this.build({ less_than: value });
  }

  lessThanOrEqualTo(value: number): FilterCondition {
    return this.build({ less_than_or_equal_to: value });
  }

  isEmpty(): FilterCondition {
    return this.build({ is_empty: true });
  }

  isNotEmpty(): FilterCondition {
    return this.build({ is_not_empty: true });
  }
}

/** Operators for checkbox properties. */
class CheckboxFilter {
  constructor(
    private readonly property: string,
    private readonly isFormula = false,
  ) {}

  private build(condition: Record<string, unknown>): FilterCondition {
    if (this.isFormula) {
      return { property: this.property, formula: { checkbox: condition } };
    }
    return { property: this.property, checkbox: condition };
  }

  equals(value: boolean): FilterCondition {
    return this.build({ equals: value });
  }

  doesNotEqual(value: boolean): FilterCondition {
    return this.build({ does_not_equal: value });
  }
}

/** Operators for select properties. */
class SelectFilter {
  constructor(private readonly property: string) {}

  /** Match a page whose option is the name, or one of the names. */
  equals(value: string | string[]): FilterCondition {
    assertOptionFilterValue(value, 'select().equals');
    return { property: this.property, select: { equals: value } };
  }

  /** Match a page whose option is not the name, or is none of the names. */
  doesNotEqual(value: string | string[]): FilterCondition {
    assertOptionFilterValue(value, 'select().doesNotEqual');
    return { property: this.property, select: { does_not_equal: value } };
  }

  isEmpty(): FilterCondition {
    return { property: this.property, select: { is_empty: true } };
  }

  isNotEmpty(): FilterCondition {
    return { property: this.property, select: { is_not_empty: true } };
  }
}

/** Operators for multi-select properties. */
class MultiSelectFilter {
  constructor(private readonly property: string) {}

  /** Match a page whose options include the name, or one of the names. */
  contains(value: string | string[]): FilterCondition {
    assertOptionFilterValue(value, 'multiSelect().contains');
    return { property: this.property, multi_select: { contains: value } };
  }

  /** Match a page whose options do not include the name, or include none of the names. */
  doesNotContain(value: string | string[]): FilterCondition {
    assertOptionFilterValue(value, 'multiSelect().doesNotContain');
    return { property: this.property, multi_select: { does_not_contain: value } };
  }

  isEmpty(): FilterCondition {
    return { property: this.property, multi_select: { is_empty: true } };
  }

  isNotEmpty(): FilterCondition {
    return { property: this.property, multi_select: { is_not_empty: true } };
  }
}

/**
 * Operators for status properties.
 *
 * `equals` and `doesNotEqual` match status option names only. On API version `2026-12-01`,
 * Notion returns a `400 validation_error` for a name that matches no option. Use
 * `groupEquals` and `groupDoesNotEqual` to match a status group, such as `Complete`.
 */
class StatusFilter {
  constructor(private readonly property: string) {}

  /** Match a page whose status is the option, or one of the options. */
  equals(value: string | string[]): FilterCondition {
    assertOptionFilterValue(value, 'status().equals');
    return { property: this.property, status: { equals: value } };
  }

  /** Match a page whose status is not the option, or is none of the options. */
  doesNotEqual(value: string | string[]): FilterCondition {
    assertOptionFilterValue(value, 'status().doesNotEqual');
    return { property: this.property, status: { does_not_equal: value } };
  }

  /** Match a page whose status is in the group, or in one of the groups. */
  groupEquals(value: string | string[]): FilterCondition {
    assertOptionFilterValue(value, 'status().groupEquals');
    return { property: this.property, status: { group_equals: value } };
  }

  /** Match a page whose status is not in the group, or in none of the groups. */
  groupDoesNotEqual(value: string | string[]): FilterCondition {
    assertOptionFilterValue(value, 'status().groupDoesNotEqual');
    return { property: this.property, status: { group_does_not_equal: value } };
  }

  isEmpty(): FilterCondition {
    return { property: this.property, status: { is_empty: true } };
  }

  isNotEmpty(): FilterCondition {
    return { property: this.property, status: { is_not_empty: true } };
  }
}

/** Operators for date properties and timestamp filters. */
class DateFilter {
  constructor(
    private readonly key: string,
    private readonly isTimestamp: boolean,
    private readonly isFormula = false,
  ) {}

  private wrap(condition: Record<string, unknown>): FilterCondition {
    if (this.isFormula) {
      return { property: this.key, formula: { date: condition } };
    }
    if (this.isTimestamp) {
      return { timestamp: this.key, [this.key]: condition };
    }
    return { property: this.key, date: condition };
  }

  equals(value: string): FilterCondition {
    return this.wrap({ equals: value });
  }

  before(value: string): FilterCondition {
    return this.wrap({ before: value });
  }

  after(value: string): FilterCondition {
    return this.wrap({ after: value });
  }

  onOrBefore(value: string): FilterCondition {
    return this.wrap({ on_or_before: value });
  }

  onOrAfter(value: string): FilterCondition {
    return this.wrap({ on_or_after: value });
  }

  pastWeek(): FilterCondition {
    return this.wrap({ past_week: {} });
  }

  pastMonth(): FilterCondition {
    return this.wrap({ past_month: {} });
  }

  pastYear(): FilterCondition {
    return this.wrap({ past_year: {} });
  }

  nextWeek(): FilterCondition {
    return this.wrap({ next_week: {} });
  }

  nextMonth(): FilterCondition {
    return this.wrap({ next_month: {} });
  }

  nextYear(): FilterCondition {
    return this.wrap({ next_year: {} });
  }

  isEmpty(): FilterCondition {
    return this.wrap({ is_empty: true });
  }

  isNotEmpty(): FilterCondition {
    return this.wrap({ is_not_empty: true });
  }
}

/**
 * Operators for people properties. `contains` and `doesNotContain` accept a user ID or a
 * permission group ID. A `created_by` or `last_edited_by` filter matches only users and bots.
 */
class PeopleFilter {
  constructor(private readonly property: string) {}

  contains(userId: string): FilterCondition {
    return { property: this.property, people: { contains: userId } };
  }

  doesNotContain(userId: string): FilterCondition {
    return { property: this.property, people: { does_not_contain: userId } };
  }

  isEmpty(): FilterCondition {
    return { property: this.property, people: { is_empty: true } };
  }

  isNotEmpty(): FilterCondition {
    return { property: this.property, people: { is_not_empty: true } };
  }
}

/** Operators for relation properties. */
class RelationFilter {
  constructor(private readonly property: string) {}

  contains(pageId: string): FilterCondition {
    return { property: this.property, relation: { contains: pageId } };
  }

  doesNotContain(pageId: string): FilterCondition {
    return { property: this.property, relation: { does_not_contain: pageId } };
  }

  isEmpty(): FilterCondition {
    return { property: this.property, relation: { is_empty: true } };
  }

  isNotEmpty(): FilterCondition {
    return { property: this.property, relation: { is_not_empty: true } };
  }
}

/** Operators for files properties. */
class FilesFilter {
  constructor(private readonly property: string) {}

  isEmpty(): FilterCondition {
    return { property: this.property, files: { is_empty: true } };
  }

  isNotEmpty(): FilterCondition {
    return { property: this.property, files: { is_not_empty: true } };
  }
}

/** Operators for formula properties. */
class FormulaFilter {
  constructor(private readonly property: string) {}

  text(): TextFilter {
    return new TextFilter(this.property, 'formula', true);
  }

  number(): NumberFilter {
    return new NumberFilter(this.property, true);
  }

  checkbox(): CheckboxFilter {
    return new CheckboxFilter(this.property, true);
  }

  date(): DateFilter {
    return new DateFilter(this.property, false, true);
  }
}

// ---------------------------------------------------------------------------
// Compound filters
// ---------------------------------------------------------------------------

/**
 * Combine filters with AND logic.
 *
 * @example
 * ```ts
 * filter.and(
 *   filter.status('Status').equals('Active'),
 *   filter.select('Priority').equals('High'),
 * )
 * ```
 */
function and(...conditions: FilterCondition[]): FilterCondition {
  return { and: conditions };
}

/**
 * Combine filters with OR logic.
 *
 * @example
 * ```ts
 * filter.or(
 *   filter.date('Due').before('2025-02-01'),
 *   filter.date('Due').isEmpty(),
 * )
 * ```
 */
function or(...conditions: FilterCondition[]): FilterCondition {
  return { or: conditions };
}

// ---------------------------------------------------------------------------
// Public export
// ---------------------------------------------------------------------------

/**
 * Chainable database filter builders for Notion's query API.
 *
 * @example
 * ```ts
 * import { filter } from '@visus-io/notion-sdk-ts';
 *
 * notion.dataSources.query('data-source-id', {
 *   filter: filter.and(
 *     filter.status('Status').equals('Active'),
 *     filter.number('Score').greaterThan(80),
 *     filter.or(
 *       filter.date('Due Date').before('2025-02-01'),
 *       filter.date('Due Date').isEmpty(),
 *     ),
 *   ),
 * });
 * ```
 *
 * @category Helpers
 */
export const filter = {
  // Property filters
  text: (property: string) => new TextFilter(property, 'rich_text'),
  title: (property: string) => new TextFilter(property, 'title'),
  url: (property: string) => new TextFilter(property, 'url'),
  email: (property: string) => new TextFilter(property, 'email'),
  phoneNumber: (property: string) => new TextFilter(property, 'phone_number'),
  number: (property: string) => new NumberFilter(property),
  checkbox: (property: string) => new CheckboxFilter(property),
  select: (property: string) => new SelectFilter(property),
  multiSelect: (property: string) => new MultiSelectFilter(property),
  status: (property: string) => new StatusFilter(property),
  date: (property: string) => new DateFilter(property, false),
  people: (property: string) => new PeopleFilter(property),
  relation: (property: string) => new RelationFilter(property),
  files: (property: string) => new FilesFilter(property),
  formula: (property: string) => new FormulaFilter(property),

  // Timestamp filters
  createdTime: () => new DateFilter('created_time', true),
  lastEditedTime: () => new DateFilter('last_edited_time', true),

  // Compound filters
  and,
  or,
};
