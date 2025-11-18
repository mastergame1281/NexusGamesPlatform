import { Scalar, CustomScalar } from '@nestjs/graphql';
import { Kind, ValueNode } from 'graphql';

@Scalar('JSON', () => Object)
export class JSONScalar implements CustomScalar<object, object> {
  description = 'JSON custom scalar type';

  parseValue(value: unknown): object {
    return value as object;
  }

  serialize(value: unknown): object {
    return value as object;
  }

  parseLiteral(ast: ValueNode): object {
    if (ast.kind === Kind.OBJECT) {
      return this.parseObject(ast);
    }
    return {};
  }

  private parseObject(ast: any): object {
    const value = Object.create(null);
    ast.fields.forEach((field: any) => {
      value[field.name.value] = this.parseLiteral(field.value);
    });
    return value;
  }
}
