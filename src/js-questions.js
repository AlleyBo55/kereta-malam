// Display these snippets as text. Answers use the printed value of one primitive.
export const questions = [
  {
    code: 'const car = 5\nconsole.log(car + 1)',
    choices: ['5', '6', '51', '4'], answer: '6',
    hint: 'Both values are numbers. Add one to the car number.'
  },
  {
    code: 'const car = "5"\nconsole.log(car + 1)',
    choices: ['6', '15', '5', '51'], answer: '51',
    hint: 'With a string on the left, + joins the two values as text.'
  },
  {
    code: 'const seats = 2 + 3 * 4\nconsole.log(seats)',
    choices: ['14', '20', '24', '9'], answer: '14',
    hint: 'Multiply first, then add the two extra seats.'
  },
  {
    code: 'const hour = 23\nconsole.log((hour + 3) % 24)',
    choices: ['26', '3', '2', '0'], answer: '2',
    hint: 'The % operator gives the remainder after division.'
  },
  {
    code: 'const now = "23:36"\nconsole.log(now.slice(3))',
    choices: ['23', '36', ':36', '6'], answer: '36',
    hint: 'Start at index 3 and keep the rest. Counting starts at 0.'
  },
  {
    code: 'const name = "Kai"\nconsole.log(name[1])',
    choices: ['a', 'K', 'i', 'Kai'], answer: 'a',
    hint: 'The first character has index 0.'
  },
  {
    code: 'const line = "KRL 6"\nconsole.log(line.length)',
    choices: ['3', '4', '6', '5'], answer: '5',
    hint: 'Count every character, including the space.'
  },
  {
    code: 'const sign = "Sudimara"\nconsole.log(sign.endsWith("ra"))',
    choices: ['ra', 'false', 'true', '6'], answer: 'true',
    hint: 'Compare the last two letters with the supplied text.'
  },
  {
    code: 'const who = "Kai"\nconsole.log(who === "kai")',
    choices: ['false', 'true', 'Kai', 'undefined'], answer: 'false',
    hint: 'JavaScript treats uppercase and lowercase letters as different characters.'
  },
  {
    code: 'const seat = "07"\nconsole.log(Number(seat) + 2)',
    choices: ['072', '9', '72', '7'], answer: '9',
    hint: 'Number() turns the seat label into a number before you add 2.'
  },
  {
    code: 'let lights = 4\nlights -= 3\nconsole.log(lights)',
    choices: ['4', '7', '3', '1'], answer: '1',
    hint: 'Subtract 3 and store the result back in lights.'
  },
  {
    code: 'let floor = 6\nconst old = floor++\nconsole.log(old)',
    choices: ['7', '5', '6', '0'], answer: '6',
    hint: 'A trailing ++ returns the value before the increase.'
  },
  {
    code: 'let car = 5\nconst next = ++car\nconsole.log(next)',
    choices: ['5', '6', '7', '4'], answer: '6',
    hint: 'A leading ++ increases the value before returning it.'
  },
  {
    code: 'const fare = "20" - "6"\nconsole.log(fare)',
    choices: ['14', '206', '26', 'NaN'], answer: '14',
    hint: 'Subtraction converts both strings to numbers.'
  },
  {
    code: 'const echo = 2 + 3 + "4"\nconsole.log(echo)',
    choices: ['9', '234', '27', '54'], answer: '54',
    hint: 'Work from left to right. Add the numbers, then append the string.'
  },
  {
    code: 'const keys = 2 ** 3\nconsole.log(keys)',
    choices: ['6', '5', '8', '9'], answer: '8',
    hint: 'The ** operator raises the first number to a power.'
  },
  {
    code: 'const time = 5.9\nconsole.log(Math.floor(time))',
    choices: ['5', '6', '5.9', '0'], answer: '5',
    hint: 'Math.floor rounds down to a whole number.'
  },
  {
    code: 'const bags = 7\nconsole.log(Math.ceil(bags / 2))',
    choices: ['3', '3.5', '14', '4'], answer: '4',
    hint: 'Group the bags in pairs. Round up if one bag is left over.'
  },
  {
    code: 'const stops = [4, 2, 6]\nconsole.log(Math.min(...stops))',
    choices: ['4', '2', '6', '12'], answer: '2',
    hint: 'The spread operator (...) passes each number to Math.min() separately.'
  },
  {
    code: 'const tag = "06"\nconsole.log(typeof tag)',
    choices: ['number', 'object', 'string', 'boolean'], answer: 'string',
    hint: 'The quotation marks determine the type of this value.'
  },
  {
    code: 'const door = 6\nconsole.log(door === "6")',
    choices: ['true', '6', 'undefined', 'false'], answer: 'false',
    hint: 'Strict equality requires the same type and value.'
  },
  {
    code: 'const eyes = 0\nconsole.log(!eyes)',
    choices: ['true', 'false', '0', '1'], answer: 'true',
    hint: 'Zero is falsy. The ! operator reverses its truth value.'
  },
  {
    code: 'const seen = "false"\nconsole.log(Boolean(seen))',
    choices: ['false', '0', 'true', 'undefined'], answer: 'true',
    hint: 'Any string containing at least one character is truthy.'
  },
  {
    code: 'const open = true\nconst lit = false\nconsole.log(open && lit)',
    choices: ['true', 'false', '1', 'null'], answer: 'false',
    hint: 'With two booleans, && returns true only if both are true.'
  },
  {
    code: 'const caller = ""\nconsole.log(caller || "Unknown")',
    choices: ['Unknown', 'true', 'false', 'null'], answer: 'Unknown',
    hint: 'An empty string is falsy, so || uses the fallback.'
  },
  {
    code: 'const voices = 0\nconsole.log(voices ?? 3)',
    choices: ['3', 'null', '0', 'false'], answer: '0',
    hint: 'The ?? fallback applies only to null or undefined.'
  },
  {
    code: 'const seats = 0\nconst msg = seats ? "Go" : "Run"\nconsole.log(msg)',
    choices: ['Go', 'false', '0', 'Run'], answer: 'Run',
    hint: 'A falsy condition selects the value after the colon.'
  },
  {
    code: 'const doors = [2, 4, 6]\nconsole.log(doors[2])',
    choices: ['4', '6', '2', 'undefined'], answer: '6',
    hint: 'Array positions start at 0. Count to index 2.'
  },
  {
    code: 'const cars = [3, 5, 7]\nconsole.log(cars.at(-1))',
    choices: ['3', '5', '7', 'undefined'], answer: '7',
    hint: 'Negative positions in at() count backward from the end.'
  },
  {
    code: 'const rows = [1, 2]\nconsole.log(rows[2])',
    choices: ['undefined', '2', 'null', '0'], answer: 'undefined',
    hint: 'There’s no item at index 2. What does JavaScript return for a missing item?'
  },
  {
    code: 'const cars = [4, 5]\nconsole.log(cars.push(6))',
    choices: ['6', '2', '5', '3'], answer: '3',
    hint: 'push() adds an item and returns the new length of the array.'
  },
  {
    code: 'const seats = [8, 9, 10]\nconsole.log(seats.pop())',
    choices: ['8', '10', '2', '9'], answer: '10',
    hint: 'pop() removes and returns the last item.'
  },
  {
    code: 'const queue = ["Kai", "Rin"]\nconsole.log(queue.shift())',
    choices: ['Kai', 'Rin', '1', '2'], answer: 'Kai',
    hint: 'shift() removes and returns the first person in line.'
  },
  {
    code: 'const seats = [3, 6, 3]\nconsole.log(seats.indexOf(3))',
    choices: ['3', '1', '0', '2'], answer: '0',
    hint: 'Find the first matching position, counting from 0.'
  },
  {
    code: 'const train = [5, 6, 7]\nconsole.log(train.includes("6"))',
    choices: ['true', 'false', '6', '1'], answer: 'false',
    hint: 'includes() checks both the value and its type.'
  },
  {
    code: 'const time = [23, 36]\nconsole.log(time.join(":"))',
    choices: ['23,36', '2336', '59', '23:36'], answer: '23:36',
    hint: 'join() places the separator between each pair of adjacent items.'
  },
  {
    code: 'const path = [1, 3, 5, 7]\nconst part = path.slice(1, 3)\nconsole.log(part.join("-"))',
    choices: ['3-5', '1-3', '3-5-7', '5-7'], answer: '3-5',
    hint: 'slice() starts at index 1 and stops just before index 3.'
  },
  {
    code: 'const rows = [2, 4, 6]\nconst lit = rows.map(x => x + 1)\nconsole.log(lit[1])',
    choices: ['3', '4', '5', '7'], answer: '5',
    hint: 'Add one to every item, then read the second result.'
  },
  {
    code: 'const a = [2, 4, 5, 7]\nconst red = a.filter(x => x > 4)\nconsole.log(red.length)',
    choices: ['3', '4', '1', '2'], answer: '2',
    hint: 'Count only the car numbers strictly greater than 4.'
  },
  {
    code: 'const steps = [2, 3, 4]\nconst add = (a, b) => a + b\nconsole.log(steps.reduce(add,1))',
    choices: ['9', '10', '24', '3'], answer: '10',
    hint: 'Start at 1, then add each entry to the running total.'
  },
  {
    code: 'const a = [3, 5]\nconst b = a\nconsole.log(a === b)',
    choices: ['false', '2', 'true', 'undefined'], answer: 'true',
    hint: 'Both variables point to the same array.'
  },
  {
    code: 'const a = [5, 6]\nconst b = [...a]\nconsole.log(a === b)',
    choices: ['false', 'true', '5', '2'], answer: 'false',
    hint: 'The spread operator (...) copies the items into a new array.'
  },
  {
    code: 'const [a, , b] = [2, 4, 8]\nconsole.log(a + b)',
    choices: ['6', '12', '14', '10'], answer: '10',
    hint: 'The empty position between commas skips the middle item.'
  },
  {
    code: 'const kai = {car: 5}\nkai.car += 1\nconsole.log(kai.car)',
    choices: ['5', '6', '51', 'undefined'], answer: '6',
    hint: 'You can still change the properties of an object declared with const.'
  },
  {
    code: 'const pass = {id: 7, fare: 2}\nconst key = "fare"\nconsole.log(pass[key])',
    choices: ['2', '7', 'fare', 'undefined'], answer: '2',
    hint: 'Use the value stored in key as the property name.'
  },
  {
    code: 'const ghost = null\nconsole.log(ghost?.name ?? "?")',
    choices: ['null', 'undefined', '?', 'name'], answer: '?',
    hint: 'Here, ghost?.name returns undefined, so ?? uses the fallback value.'
  },
  {
    code: 'const echo = x => x.repeat(2)\nconsole.log(echo("ha"))',
    choices: ['ha', 'ha2', 'ha ha', 'haha'], answer: 'haha',
    hint: 'repeat() joins copies of the text without adding spaces.'
  },
  {
    code: 'const next = (car = 5) => car+1\nconsole.log(next())',
    choices: ['5', '6', '1', 'NaN'], answer: '6',
    hint: 'Calling next() without an argument uses the default value.'
  },
  {
    code: 'let steps = 0\nfor (let i=1; i<4; i++) steps+=i\nconsole.log(steps)',
    choices: ['6', '3', '10', '4'], answer: '6',
    hint: 'Add each value of i that is still below 4.'
  },
  {
    code: 'let door = 5\nif (true) { let door = 6 }\nconsole.log(door)',
    choices: ['6', 'undefined', '5', 'true'], answer: '5',
    hint: 'The second variable named door exists only inside the braces.'
  }
]
