import { IsEmail, IsString, MinLength, Length } from 'class-validator';

export class LoginDto {
  @IsEmail()
  email: string;

  @IsString()
  @MinLength(6)
  password: string;
}

export class TwoFactorDto {
  @IsString()
  @Length(6, 6)
  code: string;
}
