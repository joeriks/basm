import { Value, formatBasicNumber } from "./types";

function repeatChar(ch: string, n: i32): string {
  let out = "";
  for (let i = 0; i < n; i++) out += ch;
  return out;
}

function formatNumericField(
  val: f64,
  intDigits: i32,
  fracDigits: i32,
  hasDot: bool,
  hasCommas: bool,
  leadDollarFixed: bool,
  leadDollarFloat: bool,
  asteriskFill: bool,
  leadPlus: bool,
  leadMinus: bool,
  trailPlus: bool,
  trailMinus: bool,
  sciCount: i32
): string {
  if (isNaN(val) || !isFinite(val)) {
    return formatBasicNumber(val);
  }
  const neg = val < 0.0;
  let absVal = Math.abs(val);

  if (sciCount >= 4) {
    // Scientific notation: mantissa scaled to intDigits.fracDigits
    let mant = absVal;
    let exp: i32 = 0;
    const minLead = intDigits > 1 ? Math.pow(10.0, <f64>(intDigits - 1)) : 1.0;
    const maxLead = Math.pow(10.0, <f64>intDigits);
    if (mant > 0.0) {
      while (mant >= maxLead) {
        mant /= 10.0;
        exp++;
      }
      while (mant < minLead) {
        mant *= 10.0;
        exp--;
      }
    }
    const factor = Math.pow(10.0, <f64>fracDigits);
    mant = Math.round(mant * factor) / factor;
    if (mant >= maxLead && mant > 0.0) {
      mant /= 10.0;
      exp++;
    }
    const intPart = <i64>Math.floor(mant + 1e-12);
    let fracStr = "";
    if (hasDot && fracDigits > 0) {
      const fPart = <i64>Math.round((mant - <f64>intPart) * factor);
      fracStr = fPart.toString();
      while (fracStr.length < fracDigits) fracStr = "0" + fracStr;
      if (fracStr.length > fracDigits) fracStr = fracStr.slice(0, fracDigits);
    }
    let signStr = "";
    if (!trailPlus && !trailMinus) {
      if (neg) signStr = "-";
      else if (leadPlus) signStr = "+";
      else signStr = " ";
    }
    let trailStr = "";
    if (trailPlus) trailStr = neg ? "-" : "+";
    else if (trailMinus) trailStr = neg ? "-" : " ";

    let intStr = intPart.toString();
    while (intStr.length < intDigits) intStr = " " + intStr;
    const expAbs = Math.abs(exp);
    const expSign = exp >= 0 ? "+" : "-";
    let expDigits = expAbs.toString();
    while (expDigits.length < 2) expDigits = "0" + expDigits;
    let expText = "E" + expSign + expDigits;
    if (expText.length < sciCount) {
      expText = expText + repeatChar(" ", sciCount - expText.length);
    }
    return (
      (leadDollarFixed ? "$" : "") +
      signStr +
      intStr +
      (hasDot ? "." + fracStr : "") +
      expText +
      trailStr
    );
  }

  // Fixed-point rounding
  const factor = Math.pow(10.0, <f64>fracDigits);
  const roundedAbs = Math.round(absVal * factor) / factor;
  const intPart = <i64>Math.floor(roundedAbs + 1e-12);
  let intDigitsStr = intPart.toString();

  if (hasCommas) {
    let withCommas = "";
    let count: i32 = 0;
    for (let k = intDigitsStr.length - 1; k >= 0; k--) {
      if (count > 0 && count % 3 == 0) {
        withCommas = "," + withCommas;
      }
      withCommas = intDigitsStr.slice(k, k + 1) + withCommas;
      count++;
    }
    intDigitsStr = withCommas;
  }

  let fracStr = "";
  if (hasDot && fracDigits > 0) {
    let fPart = <i64>Math.round((roundedAbs - <f64>intPart) * factor);
    fracStr = fPart.toString();
    while (fracStr.length < fracDigits) fracStr = "0" + fracStr;
    if (fracStr.length > fracDigits) fracStr = fracStr.slice(fracStr.length - fracDigits);
  }

  let signPrefix = "";
  let signSuffix = "";
  if (trailPlus) {
    signSuffix = neg ? "-" : "+";
  } else if (trailMinus) {
    signSuffix = neg ? "-" : " ";
  } else {
    if (neg) signPrefix = "-";
    else if (leadPlus) signPrefix = "+";
  }

  let core = intDigitsStr + (hasDot ? "." + fracStr : "");
  const padChar = asteriskFill ? "*" : " ";

  // Total width allocated for integer + sign + optional floating '$' + decimal fraction
  let slotWidth = intDigits;
  if (leadPlus || leadMinus) slotWidth += 1;
  if (leadDollarFloat) slotWidth += 1;
  if (hasDot) slotWidth += 1 + fracDigits;

  if (leadDollarFloat) {
    core = "$" + core;
  }
  if (signPrefix.length > 0 && !leadDollarFixed && !asteriskFill) {
    core = signPrefix + core;
    signPrefix = "";
  }

  if (core.length > slotWidth) {
    // Overflow: prefix '%' per DEC/MS BASIC PRINT USING
    const prefix = (leadDollarFixed ? "$" : "") + signPrefix;
    return "%" + prefix + core + signSuffix;
  }

  let padLen = slotWidth - core.length - signPrefix.length;
  if (padLen < 0) padLen = 0;
  let padded = repeatChar(padChar, padLen) + signPrefix + core;
  if (leadDollarFixed) {
    padded = "$" + padded;
  }
  return padded + signSuffix;
}

function formatStringField(s: string, width: i32, mode: i32): string {
  // mode: 0 = left ('L / \..\), 1 = right ('R), 2 = center ('C), 3 = extend ('E), 4 = & (full)
  if (mode == 4) return s;
  if (mode == 3 && s.length >= width) return s;
  if (s.length > width) return s.slice(0, width);
  const diff = width - s.length;
  if (mode == 1) {
    return repeatChar(" ", diff) + s;
  }
  if (mode == 2) {
    const leftPad = diff >> 1;
    const rightPad = diff - leftPad;
    return repeatChar(" ", leftPad) + s + repeatChar(" ", rightPad);
  }
  return s + repeatChar(" ", diff);
}

/**
 * Formats values according to a DEC BASIC-PLUS / MS BASIC PRINT USING image string.
 */
export function formatPrintUsing(image: string, values: Array<Value>): string {
  let out = "";
  let argIdx: i32 = 0;
  let safety: i32 = 0;

  while (safety < 1000) {
    safety++;
    let i: i32 = 0;
    let consumedAnyArg = false;

    while (i < image.length) {
      const ch = image.charCodeAt(i);

      // '_' literal escape
      if (ch == 95 && i + 1 < image.length) {
        out += image.slice(i + 1, i + 2);
        i += 2;
        continue;
      }

      // '!' single-char string field
      if (ch == 33) {
        if (argIdx < values.length) {
          const s = values[argIdx].isStr ? values[argIdx].str : formatBasicNumber(values[argIdx].num);
          argIdx++;
          consumedAnyArg = true;
          out += s.length > 0 ? s.slice(0, 1) : " ";
        } else {
          out += "!";
        }
        i++;
        continue;
      }

      // '&' full-string field
      if (ch == 38) {
        if (argIdx < values.length) {
          const s = values[argIdx].isStr ? values[argIdx].str : formatBasicNumber(values[argIdx].num);
          argIdx++;
          consumedAnyArg = true;
          out += s;
        } else {
          out += "&";
        }
        i++;
        continue;
      }

      // '\   \' fixed string field
      if (ch == 92) {
        const close = image.indexOf("\\", i + 1);
        if (close > i) {
          const width = close - i + 1;
          if (argIdx < values.length) {
            const s = values[argIdx].isStr ? values[argIdx].str : formatBasicNumber(values[argIdx].num);
            argIdx++;
            consumedAnyArg = true;
            out += formatStringField(s, width, 0);
          } else {
            out += image.slice(i, close + 1);
          }
          i = close + 1;
          continue;
        }
      }

      // DEC BASIC-PLUS 'LLLL / 'RRRR / 'CCCC / 'EEEE (not apostrophe inside words like YOU'RE)
      const prevAlpha =
        i > 0 &&
        ((image.charCodeAt(i - 1) >= 65 && image.charCodeAt(i - 1) <= 90) ||
          (image.charCodeAt(i - 1) >= 97 && image.charCodeAt(i - 1) <= 122));
      if (ch == 39 && !prevAlpha && i + 1 < image.length) {
        const nextCh = image.charCodeAt(i + 1);
        if (nextCh == 76 || nextCh == 82 || nextCh == 67 || nextCh == 69 ||
            nextCh == 108 || nextCh == 114 || nextCh == 99 || nextCh == 101) {
          const upperNext = nextCh >= 97 ? nextCh - 32 : nextCh;
          let j = i + 1;
          while (j < image.length) {
            const c = image.charCodeAt(j);
            const uc = c >= 97 ? c - 32 : c;
            if (uc != upperNext) break;
            j++;
          }
          const width = j - i;
          let mode: i32 = 0;
          if (upperNext == 82) mode = 1;
          else if (upperNext == 67) mode = 2;
          else if (upperNext == 69) mode = 3;
          if (argIdx < values.length) {
            const s = values[argIdx].isStr ? values[argIdx].str : formatBasicNumber(values[argIdx].num);
            argIdx++;
            consumedAnyArg = true;
            out += formatStringField(s, width, mode);
          } else {
            out += image.slice(i, j);
          }
          i = j;
          continue;
        }
      }

      // Check start of a numeric field: '#', '**', '$$', '$*', '+/-#' etc.
      let isNumField = false;
      if (ch == 35) {
        isNumField = true;
      } else if (ch == 46 && i + 1 < image.length && image.charCodeAt(i + 1) == 35) {
        isNumField = true;
      } else if ((ch == 43 || ch == 45) && i + 1 < image.length) {
        const c1 = image.charCodeAt(i + 1);
        if (c1 == 35 || c1 == 46 || c1 == 36 || c1 == 42) isNumField = true;
      } else if (ch == 36 && i + 1 < image.length) {
        const c1 = image.charCodeAt(i + 1);
        if (c1 == 36 || c1 == 42 || c1 == 35 || c1 == 46) isNumField = true;
      } else if (ch == 42 && i + 1 < image.length && image.charCodeAt(i + 1) == 42) {
        isNumField = true;
      }

      if (isNumField && argIdx < values.length) {
        let j = i;
        let leadPlus = false;
        let leadMinus = false;
        let leadDollarFixed = false;
        let leadDollarFloat = false;
        let asteriskFill = false;

        if (j < image.length && image.charCodeAt(j) == 43) {
          leadPlus = true;
          j++;
        } else if (j < image.length && image.charCodeAt(j) == 45) {
          leadMinus = true;
          j++;
        }

        if (j + 1 < image.length && image.charCodeAt(j) == 36 && image.charCodeAt(j + 1) == 36) {
          leadDollarFloat = true;
          j += 2;
        } else if (j + 1 < image.length && image.charCodeAt(j) == 42 && image.charCodeAt(j + 1) == 42) {
          asteriskFill = true;
          j += 2;
          if (j < image.length && image.charCodeAt(j) == 36) {
            leadDollarFloat = true;
            j++;
          }
        } else if (j < image.length && image.charCodeAt(j) == 36) {
          leadDollarFixed = true;
          j++;
          if (j + 1 < image.length && image.charCodeAt(j) == 42 && image.charCodeAt(j + 1) == 42) {
            asteriskFill = true;
            j += 2;
          }
        }

        let intSlots: i32 = asteriskFill ? 2 : 0;
        if (leadDollarFloat && !asteriskFill) intSlots += 1;
        let hasCommas = false;
        while (j < image.length) {
          const c = image.charCodeAt(j);
          if (c == 35) {
            intSlots++;
            j++;
          } else if (c == 44 && j + 1 < image.length && (image.charCodeAt(j + 1) == 35 || image.charCodeAt(j + 1) == 46)) {
            hasCommas = true;
            if (image.charCodeAt(j + 1) == 35) intSlots++;
            j++;
          } else {
            break;
          }
        }

        let hasDot = false;
        let fracDigits: i32 = 0;
        if (j < image.length && image.charCodeAt(j) == 46) {
          hasDot = true;
          j++;
          while (j < image.length && image.charCodeAt(j) == 35) {
            fracDigits++;
            j++;
          }
        }

        let sciCount: i32 = 0;
        while (j < image.length && image.charCodeAt(j) == 94) {
          sciCount++;
          j++;
        }

        let trailPlus = false;
        let trailMinus = false;
        if (j < image.length && image.charCodeAt(j) == 43) {
          trailPlus = true;
          j++;
        } else if (j < image.length && image.charCodeAt(j) == 45) {
          trailMinus = true;
          j++;
        }

        if (intSlots == 0 && !hasDot) {
          // False alarm (e.g. standalone '$')
          out += image.slice(i, i + 1);
          i++;
          continue;
        }

        const v = values[argIdx];
        argIdx++;
        consumedAnyArg = true;
        const num = v.isStr ? 0.0 : v.num;
        out += formatNumericField(
          num,
          intSlots,
          fracDigits,
          hasDot,
          hasCommas,
          leadDollarFixed,
          leadDollarFloat,
          asteriskFill,
          leadPlus,
          leadMinus,
          trailPlus,
          trailMinus,
          sciCount
        );
        i = j;
        continue;
      }

      // Literal character
      out += image.slice(i, i + 1);
      i++;
    }

    if (argIdx >= values.length || !consumedAnyArg) {
      break;
    }
    out += "\n";
  }

  return out;
}
