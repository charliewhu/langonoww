# Langonoww

A reading companion where a User tracks which words they know while working through Texts in each Language they are learning.

## Language

**User**:
A person using Langonoww. A User has one Reader per Language they read.
_Avoid_: Account

**Language**:
A language offered by the app, identified by a code such as `es`, that owns its Dictionaries.
_Avoid_: Using "language" as the Reading aggregate, locale

**Reader**:
A User's reading activity in one Language; the aggregate root containing that User's Texts and Words for that Language.
_Avoid_: Using "reader" to mean the User, user-language, profile

**Dictionary**:
A translation resource owned by a Language, mapping words in that Language to translations in another language.

**Dictionary entry**:
One headword and part of speech in a Dictionary, holding its translations and the word forms that resolve to it.

**Translation**:
A translation of a Dictionary entry into the gloss language, shown as a short sense such as `friend (noun)`.
_Avoid_: Gloss, definition

## Reading

**Text**:
A piece of reading content made up of word occurrences and non-word content such as punctuation and whitespace.

**Word**:
A distinct lexical item encountered by a Reader. Repeated occurrences of a word refer to the same Word.
_Avoid_: Token, term

**Word occurrence**:
A single appearance of a Word in a Text.
_Avoid_: Token

**Word status**:
The Reader's relationship to a Word, one of Known, Unknown, or Difficult.

**Known**:
A Word status meaning the Reader knows the word.

**Unknown**:
The default or cleared Word status: the Reader has not currently marked the Word Known or Difficult.
_Avoid_: Using "unknown" for the Unfamiliar status

**Difficult**:
A Word status meaning the Reader finds the word hard.

**Unfamiliar word**:
A word occurrence whose Word is not Known, meaning its status is Unknown or Difficult.
_Avoid_: Unknown word, unknown

**Unfamiliar count**:
The number of unfamiliar word occurrences in a Text.

**Unfamiliar percentage**:
The unfamiliar count divided by all word occurrences in the Text, rounded to the nearest whole percent; zero when the Text has no word occurrences.

**Complete a Text**:
Mark every Unknown Word in a Text as Known, leaving Difficult Words unchanged. A completion records the Text as Completed for the Reader and increments the Seen count of every Word in the Text by the number of its occurrences.

**Completed text**:
A Text that a Reader has completed at least once. Completion is historical; later Word status changes do not remove it.

**Seen**:
A Reader encountering a Word, either by marking it Known or Difficult from Unknown (one sighting), or by completing a Text that contains it (one sighting per occurrence). Marking a Word already Known or Difficult, or clearing it to Unknown, is not a sighting.
_Avoid_: Viewed, encountered as a count

**Seen count**:
The number of times a Reader has Seen a Word.
