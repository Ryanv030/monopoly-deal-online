"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.RentType = exports.PropertyColor = exports.ActionType = exports.CardType = void 0;
var CardType;
(function (CardType) {
    CardType["MONEY"] = "MONEY";
    CardType["PROPERTY"] = "PROPERTY";
    CardType["PROPERTY_WILDCARD"] = "PROPERTY_WILDCARD";
    CardType["ACTION"] = "ACTION";
    CardType["RENT"] = "RENT";
})(CardType || (exports.CardType = CardType = {}));
var ActionType;
(function (ActionType) {
    ActionType["PASS_GO"] = "PASS_GO";
    ActionType["SLY_DEAL"] = "SLY_DEAL";
    ActionType["FORCE_DEAL"] = "FORCE_DEAL";
    ActionType["DEAL_BREAKER"] = "DEAL_BREAKER";
    ActionType["JUST_SAY_NO"] = "JUST_SAY_NO";
    ActionType["DEBT_COLLECTOR"] = "DEBT_COLLECTOR";
    ActionType["ITS_MY_BIRTHDAY"] = "ITS_MY_BIRTHDAY";
    ActionType["DOUBLE_THE_RENT"] = "DOUBLE_THE_RENT";
    ActionType["HOUSE"] = "HOUSE";
    ActionType["HOTEL"] = "HOTEL";
})(ActionType || (exports.ActionType = ActionType = {}));
var PropertyColor;
(function (PropertyColor) {
    PropertyColor["BROWN"] = "BROWN";
    PropertyColor["LIGHT_BLUE"] = "LIGHT_BLUE";
    PropertyColor["PINK"] = "PINK";
    PropertyColor["ORANGE"] = "ORANGE";
    PropertyColor["RED"] = "RED";
    PropertyColor["YELLOW"] = "YELLOW";
    PropertyColor["GREEN"] = "GREEN";
    PropertyColor["BLUE"] = "BLUE";
    PropertyColor["RAILROAD"] = "RAILROAD";
    PropertyColor["UTILITY"] = "UTILITY";
    PropertyColor["WILD"] = "WILD";
})(PropertyColor || (exports.PropertyColor = PropertyColor = {}));
var RentType;
(function (RentType) {
    RentType["STANDARD"] = "STANDARD";
    RentType["WILD"] = "WILD";
})(RentType || (exports.RentType = RentType = {}));
//# sourceMappingURL=types.js.map